import { Analytics } from '@vercel/analytics/react';
import {
  BarChart3,
  Bookmark,
  LogIn,
  LogOut,
  RefreshCw,
  SlidersHorizontal,
  Type,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AnalyticsModal } from './components/AnalyticsModal';
import { BottomTabBar, TabKey } from './components/BottomTabBar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PWAInstallPromptModal } from './components/PWAInstallPromptModal';
import { PWAUpdateBanner } from './components/PWAUpdateBanner';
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
import { usePWAUpdate } from './utils/pwaUpdates';

type AppRoute =
  | { screen: 'welcome' }
  | { screen: 'tabs'; tab: TabKey; sharedPhotoId?: string }
  | { screen: 'photo360'; placeId: string; returnTab: TabKey };

function parseHashRoute(): AppRoute {
  const rawHash = window.location.hash.replace(/^#/, '');
  const [hashPath, queryString] = rawHash.split('?');
  if (hashPath.startsWith('/place/')) {
    const placeId = decodeURIComponent(hashPath.slice('/place/'.length));
    if (placeId) {
      return { screen: 'photo360', placeId, returnTab: 'explore' };
    }
  }
  if (hashPath === '/map') {
    return { screen: 'tabs', tab: 'map' };
  }
  if (hashPath === '/community') {
    const params = new URLSearchParams(queryString || '');
    const sharedPhotoId = params.get('photo') || undefined;
    return { screen: 'tabs', tab: 'community', sharedPhotoId };
  }
  if (hashPath.startsWith('/community/')) {
    const sharedPhotoId = decodeURIComponent(hashPath.slice('/community/'.length)) || undefined;
    return { screen: 'tabs', tab: 'community', sharedPhotoId };
  }
  if (hashPath === '/businesses') {
    return { screen: 'tabs', tab: 'businesses' };
  }
  if (hashPath === '/about') {
    return { screen: 'tabs', tab: 'about' };
  }
  if (hashPath === '/gallery') {
    return { screen: 'tabs', tab: 'gallery' };
  }
  if (hashPath === '/explore') {
    return { screen: 'tabs', tab: 'explore' };
  }
  return { screen: 'welcome' };
}

function AppContent({
  lang,
  onChangeLang,
  largeText,
  onToggleLargeText,
}: {
  lang: Language;
  onChangeLang: (nextLang: Language) => void;
  largeText: boolean;
  onToggleLargeText: () => void;
}) {
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute());
  const [showAppQRModal, setShowAppQRModal] = useState(false);
  const [showAnalyticsModal, setShowAnalyticsModal] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [showPrefsMenu, setShowPrefsMenu] = useState(false);
  const [isTourActive, setIsTourActive] = useState(false);
  const {
    needRefresh,
    checking: checkingUpdate,
    checkStatus: updateCheckStatus,
    appVersion,
    checkForUpdates,
    applyUpdate,
  } = usePWAUpdate();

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
    setShowPrefsMenu(false);
    window.location.hash = `/${tab}`;
    setRoute({ screen: 'tabs', tab });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigateToPlace = useCallback((placeId: string, returnTab: TabKey) => {
    setShowAccountMenu(false);
    setShowPrefsMenu(false);
    window.location.hash = `/place/${encodeURIComponent(placeId)}`;
    setRoute({ screen: 'photo360', placeId, returnTab });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return (
    <>
      {route.screen === 'welcome' && (
        <WelcomeScreen
          onEnterGallery={() => navigateToTab('explore')}
          largeText={largeText}
          onToggleLargeText={onToggleLargeText}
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
        <div className="min-h-[100dvh] bg-[#FAF9F6] text-[#1C1917] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
          <header className="sticky top-0 z-20 border-b border-[#E7E5E4] bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur-md shadow-[0_4px_20px_rgba(28,25,23,0.04)]">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3.5 py-2.5 sm:px-6">
              <button
                type="button"
                onClick={() => navigateToTab('explore')}
                className="flex shrink-0 items-center gap-2 text-left cursor-pointer sm:gap-2.5"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E7E5E4] bg-white p-0.5 sm:h-11 sm:w-11">
                  <img
                    src="/assets/logo-icon.png"
                    alt="Motupe360"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="shrink-0">
                  <div className="font-display text-[17px] leading-none font-bold tracking-tight whitespace-nowrap text-[#1C1917] sm:text-xl">
                    Motupe<span className="text-[#F97316]">360°</span>
                  </div>
                  <div className="mt-0.5 text-[11px] leading-tight font-semibold tracking-wide whitespace-nowrap text-[#57534E]">
                    Lambayeque · Perú
                  </div>
                </div>
              </button>

              <div className="relative flex shrink-0 items-center gap-1.5 sm:gap-2">
                {/* Desktop / tablet expanded controls */}
                <div className="hidden sm:flex items-center gap-2">
                  <div className="flex items-center rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => onChangeLang('es')}
                      className={`rounded-lg px-2.5 py-1 whitespace-nowrap transition-colors cursor-pointer ${
                        lang === 'es'
                          ? 'bg-[#1C1917] text-white'
                          : 'text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      ES
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeLang('en')}
                      className={`rounded-lg px-2.5 py-1 whitespace-nowrap transition-colors cursor-pointer ${
                        lang === 'en'
                          ? 'bg-[#1C1917] text-white'
                          : 'text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      EN
                    </button>
                  </div>

                  <PWAInstallButton variant="compact" lang={lang} />

                  <button
                    type="button"
                    onClick={onToggleLargeText}
                    aria-pressed={largeText}
                    aria-label={largeText ? t.textSizeNormal : t.textSizeLarge}
                    title={largeText ? t.textSizeNormal : t.textSizeLarge}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                      largeText
                        ? 'border-[#1C1917] bg-[#1C1917] text-white'
                        : 'border-[#E7E5E4] bg-white text-[#57534E] hover:border-[#FDBA74] hover:bg-[#FFF7ED] hover:text-[#1C1917]'
                    }`}
                  >
                    <Type size={15} className={largeText ? 'text-[#F97316]' : ''} />
                  </button>
                </div>

                {/* Mobile grouped preferences button (language, text size, install) */}
                <button
                  type="button"
                  onClick={() => {
                    setShowAccountMenu(false);
                    setShowPrefsMenu((prev) => !prev);
                  }}
                  aria-expanded={showPrefsMenu}
                  aria-label={t.headerPrefsAria}
                  title={t.headerPrefsAria}
                  className={`flex h-9 items-center gap-1 rounded-xl border px-2 text-[11px] font-bold transition-colors sm:hidden cursor-pointer ${
                    showPrefsMenu || largeText
                      ? 'border-[#1C1917] bg-[#1C1917] text-white'
                      : 'border-[#E7E5E4] bg-white text-[#57534E] hover:border-[#FDBA74] hover:bg-[#FFF7ED] hover:text-[#1C1917]'
                  }`}
                >
                  <SlidersHorizontal
                    size={13}
                    className={showPrefsMenu || largeText ? 'text-[#F97316]' : 'text-[#F97316]'}
                  />
                  <span>{lang.toUpperCase()}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowPrefsMenu(false);
                    setShowAccountMenu(false);
                    navigateToTab('gallery');
                  }}
                  aria-label={t.tabSaved}
                  title={t.tabSaved}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                    route.tab === 'gallery'
                      ? 'border-[#1C1917] bg-[#1C1917] text-white'
                      : 'border-[#E7E5E4] bg-white text-[#57534E] hover:border-[#FDBA74] hover:bg-[#FFF7ED] hover:text-[#1C1917]'
                  }`}
                >
                  <Bookmark size={15} className={route.tab === 'gallery' ? 'text-[#F97316]' : ''} />
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowAnalyticsModal(true)}
                    className="hidden sm:flex h-9 items-center gap-1.5 rounded-xl bg-[#1C1917] px-3 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#292524] cursor-pointer"
                  >
                    <BarChart3 size={14} className="text-[#F97316]" />
                    <span>{t.analyticsButton}</span>
                  </button>
                )}

                {!user ? (
                  <button
                    type="button"
                    disabled={isSigningIn}
                    onClick={() => {
                      setShowPrefsMenu(false);
                      void signInWithGoogle();
                    }}
                    className="flex h-9 items-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-white px-2.5 text-xs font-semibold text-[#1C1917] whitespace-nowrap shrink-0 transition-colors hover:border-[#FDBA74] hover:bg-[#FFF7ED] sm:px-3 cursor-pointer"
                  >
                    <LogIn size={13} className="text-[#F97316]" />
                    <span>{t.signInLabel}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowPrefsMenu(false);
                      setShowAccountMenu((prev) => !prev);
                    }}
                    aria-label={user.displayName || 'Cuenta'}
                    className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 border-[#F97316] bg-white cursor-pointer"
                  >
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName || 'Usuario'}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-xs font-bold text-[#EA580C]">
                        {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                      </span>
                    )}
                  </button>
                )}

                {showPrefsMenu && (
                  <div className="absolute top-11 right-0 z-30 w-60 rounded-2xl border border-[#E7E5E4] bg-white p-3.5 shadow-[0_8px_24px_rgba(28,25,23,0.12)] sm:hidden">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1C1917]">
                        {t.headerLanguageLabel}
                      </span>
                      <div className="flex items-center rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] p-0.5 text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => onChangeLang('es')}
                          className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                            lang === 'es'
                              ? 'bg-[#1C1917] text-white'
                              : 'text-[#57534E] hover:text-[#1C1917]'
                          }`}
                        >
                          ES
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeLang('en')}
                          className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                            lang === 'en'
                              ? 'bg-[#1C1917] text-white'
                              : 'text-[#57534E] hover:text-[#1C1917]'
                          }`}
                        >
                          EN
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#E7E5E4] pt-2.5">
                      <span className="text-xs font-bold text-[#1C1917]">
                        {t.headerTextSizeLabel}
                      </span>
                      <button
                        type="button"
                        onClick={onToggleLargeText}
                        aria-pressed={largeText}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                          largeText
                            ? 'border-[#1C1917] bg-[#1C1917] text-white'
                            : 'border-[#E7E5E4] bg-[#FAF9F6] text-[#1C1917] hover:border-[#FDBA74] hover:bg-[#FFF7ED]'
                        }`}
                      >
                        <Type size={13} className="text-[#F97316]" />
                        <span>{largeText ? t.textSizeLarge : t.textSizeNormal}</span>
                      </button>
                    </div>

                    <div className="mt-2.5 flex flex-col gap-2 border-t border-[#E7E5E4] pt-2.5 empty:hidden">
                      <PWAInstallButton variant="compact" lang={lang} />
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowPrefsMenu(false);
                            setShowAnalyticsModal(true);
                          }}
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1C1917] px-3 py-2 text-xs font-semibold text-white hover:bg-[#292524] cursor-pointer"
                        >
                          <BarChart3 size={14} className="text-[#F97316]" />
                          <span>{t.analyticsButton}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {showAccountMenu && user && (
                  <div className="absolute top-11 right-0 z-30 w-64 rounded-2xl border border-[#E7E5E4] bg-white p-3 shadow-[0_8px_24px_rgba(28,25,23,0.12)]">
                    <p className="truncate text-xs font-bold text-[#1C1917]">
                      {user.displayName || user.email}
                    </p>
                    <p className="truncate text-[11px] text-[#78716C]">
                      {user.email}
                    </p>

                    <div className="mt-2.5 space-y-1 border-t border-[#E7E5E4] pt-2">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowAccountMenu(false);
                            setShowAnalyticsModal(true);
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#1C1917] hover:bg-[#F5F5F4] cursor-pointer"
                        >
                          <BarChart3 size={14} className="text-[#F97316]" />
                          <span>{t.analyticsTitle}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={checkingUpdate}
                        onClick={() => {
                          if (needRefresh) {
                            setShowAccountMenu(false);
                            void applyUpdate();
                          } else {
                            void checkForUpdates();
                          }
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#1C1917] hover:bg-[#F5F5F4] cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <RefreshCw
                            size={14}
                            className={checkingUpdate ? 'animate-spin text-[#F97316]' : 'text-[#F97316]'}
                          />
                          <span>
                            {needRefresh
                              ? t.pwaUpdateNow
                              : checkingUpdate
                                ? t.pwaCheckingUpdates
                                : updateCheckStatus === 'up-to-date'
                                  ? t.pwaUpToDate
                                  : t.pwaCheckUpdates}
                          </span>
                        </span>
                        <span className="text-[10px] font-medium tabular-nums text-[#78716C]">
                          v{appVersion}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAccountMenu(false);
                          void signOutUser();
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <LogOut size={14} />
                        <span>{t.signOut}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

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
          {route.tab === 'community' && (
            <CommunityScreen
              lang={lang}
              highlightedPhotoId={route.sharedPhotoId}
            />
          )}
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

      <PWAInstallPromptModal lang={lang} />
      <PWAUpdateBanner lang={lang} isTabsView={route.screen === 'tabs'} />
      <OfflineIndicator lang={lang} />
      <Analytics />
    </>
  );
}

const LARGE_TEXT_STORAGE_KEY = 'motupe360_large_text';

export function App() {
  const [lang, setLang] = useState<Language>(() => getInitialLanguage());
  const [largeText, setLargeText] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(LARGE_TEXT_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('motupe-large-text', largeText);
  }, [largeText]);

  const handleToggleLargeText = useCallback(() => {
    setLargeText((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(LARGE_TEXT_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleChangeLang = useCallback((nextLang: Language) => {
    setLang(nextLang);
    saveLanguage(nextLang);
    document.documentElement.lang = nextLang;
  }, []);

  return (
    <AuthProvider lang={lang}>
      <AppContent
        lang={lang}
        onChangeLang={handleChangeLang}
        largeText={largeText}
        onToggleLargeText={handleToggleLargeText}
      />
    </AuthProvider>
  );
}

export default App;
