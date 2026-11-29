import { Analytics } from '@vercel/analytics/react';
import {
  BarChart3,
  Bookmark,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  Sun,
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
import { StartupSplash } from './components/StartupSplash';
import { AuthProvider, useAuth } from './context/AuthContext';
import { getInitialLanguage, Language, saveLanguage, uiText } from './i18n/translations';
import { AboutMotupeScreen } from './screens/AboutMotupeScreen';
import { BusinessesScreen } from './screens/BusinessesScreen';
import { CommunityScreen } from './screens/CommunityScreen';
import { ExploreScreen } from './screens/ExploreScreen';
import { GalleryScreen } from './screens/GalleryScreen';
import { MapScreen } from './screens/MapScreen';
import { Photo360Screen } from './screens/Photo360Screen';
import { ThemeMode, WelcomeScreen } from './screens/WelcomeScreen';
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
  themeMode,
  onSetThemeMode,
  onCycleTheme,
}: {
  lang: Language;
  onChangeLang: (nextLang: Language) => void;
  largeText: boolean;
  onToggleLargeText: () => void;
  themeMode: ThemeMode;
  onSetThemeMode: (mode: ThemeMode) => void;
  onCycleTheme: () => void;
}) {
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute());
  const [showAppQRModal, setShowAppQRModal] = useState(false);
  const [showAnalyticsModal, setShowAnalyticsModal] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [isTourActive, setIsTourActive] = useState(false);
  const [splashDone, setSplashDone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });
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

  const themeLabel =
    themeMode === 'dark'
      ? t.themeDark
      : themeMode === 'light'
        ? t.themeLight
        : t.themeAuto;

  return (
    <>
      {route.screen === 'welcome' && (
        <WelcomeScreen
          onEnterGallery={() => navigateToTab('explore')}
          onOpenMap={() => navigateToTab('map')}
          onOpenBusinesses={() => navigateToTab('businesses')}
          largeText={largeText}
          onToggleLargeText={onToggleLargeText}
          themeMode={themeMode}
          onCycleTheme={onCycleTheme}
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
        <div className="min-h-screen bg-[#f6f7f9] text-[#111318] transition-colors dark:bg-[#0b0d11] dark:text-[#f3f4f6]">
          <header className="sticky top-0 z-20 border-b border-[#e4e7ec] bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur-md dark:border-[#242a36] dark:bg-[#11141c]/95">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
              <button
                type="button"
                onClick={() => navigateToTab('explore')}
                className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#e4e7ec] bg-white p-0.5 shadow-2xs sm:h-11 sm:w-11 dark:border-[#2a3140]">
                  <img
                    src="/assets/logo-icon.png"
                    alt="Motupe360"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div className="font-display truncate text-lg leading-none font-semibold tracking-tight text-[#111318] sm:text-xl dark:text-white">
                    Motupe<span className="text-[#ef8606]">360°</span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-semibold text-[#0d9488] dark:text-[#2dd4bf]">
                    Lambayeque · Perú
                  </div>
                </div>
              </button>

              <div className="relative flex shrink-0 items-center gap-1.5 sm:gap-2">
                <div className="flex items-center rounded-lg border border-[#e4e7ec] bg-[#f6f7f9] p-0.5 text-[11px] font-semibold dark:border-[#242a36] dark:bg-[#181d27]">
                  <button
                    type="button"
                    onClick={() => onChangeLang('es')}
                    className={`rounded-md px-2 py-1 whitespace-nowrap transition-colors cursor-pointer ${
                      lang === 'es'
                        ? 'bg-[#111318] text-white dark:bg-[#ef8606]'
                        : 'text-[#4b5563] hover:text-[#111318] dark:text-[#9ca3af] dark:hover:text-white'
                    }`}
                  >
                    ES
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeLang('en')}
                    className={`rounded-md px-2 py-1 whitespace-nowrap transition-colors cursor-pointer ${
                      lang === 'en'
                        ? 'bg-[#111318] text-white dark:bg-[#ef8606]'
                        : 'text-[#4b5563] hover:text-[#111318] dark:text-[#9ca3af] dark:hover:text-white'
                    }`}
                  >
                    EN
                  </button>
                </div>

                <PWAInstallButton variant="compact" lang={lang} />

                <button
                  type="button"
                  onClick={onCycleTheme}
                  aria-label={`${t.themeLabel}: ${themeLabel}`}
                  title={`${t.themeLabel}: ${themeLabel}`}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#e4e7ec] bg-white text-[#111318] transition-colors hover:bg-[#f1f3f6] dark:border-[#242a36] dark:bg-[#181d27] dark:text-[#f3f4f6] dark:hover:bg-[#222836] cursor-pointer"
                >
                  {themeMode === 'dark' ? (
                    <Moon size={15} className="text-[#ef8606]" />
                  ) : themeMode === 'light' ? (
                    <Sun size={15} className="text-[#ef8606]" />
                  ) : (
                    <Monitor size={15} className="text-[#0d9488] dark:text-[#2dd4bf]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onToggleLargeText}
                  aria-pressed={largeText}
                  aria-label={largeText ? t.textSizeNormal : t.textSizeLarge}
                  title={largeText ? t.textSizeNormal : t.textSizeLarge}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                    largeText
                      ? 'border-[#111318] bg-[#111318] text-white dark:border-[#ef8606] dark:bg-[#ef8606]'
                      : 'border-[#e4e7ec] bg-white text-[#111318] hover:bg-[#f1f3f6] dark:border-[#242a36] dark:bg-[#181d27] dark:text-[#f3f4f6] dark:hover:bg-[#222836]'
                  }`}
                >
                  <Type size={15} />
                </button>

                <button
                  type="button"
                  onClick={() => navigateToTab('gallery')}
                  aria-label={t.tabSaved}
                  title={t.tabSaved}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                    route.tab === 'gallery'
                      ? 'border-[#ef8606] bg-[#ef8606] text-white'
                      : 'border-[#e4e7ec] bg-white text-[#111318] hover:bg-[#f1f3f6] dark:border-[#242a36] dark:bg-[#181d27] dark:text-[#f3f4f6] dark:hover:bg-[#222836]'
                  }`}
                >
                  <Bookmark size={15} />
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowAnalyticsModal(true)}
                    className="flex h-9 items-center gap-1.5 rounded-lg bg-[#111318] px-2.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#222733] dark:bg-[#ef8606] dark:hover:bg-[#d97704] cursor-pointer"
                  >
                    <BarChart3 size={14} className="text-[#ef8606] dark:text-white" />
                    <span className="hidden sm:inline">{t.analyticsButton}</span>
                  </button>
                )}

                {!user ? (
                  <button
                    type="button"
                    disabled={isSigningIn}
                    onClick={() => void signInWithGoogle()}
                    className="flex h-9 items-center gap-1.5 rounded-lg border border-[#e4e7ec] bg-white px-2.5 text-xs font-semibold text-[#111318] whitespace-nowrap shrink-0 transition-colors hover:bg-[#f1f3f6] dark:border-[#242a36] dark:bg-[#181d27] dark:text-[#f3f4f6] dark:hover:bg-[#222836] cursor-pointer"
                  >
                    <LogIn size={13} className="text-[#ef8606]" />
                    <span>{t.signInLabel}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAccountMenu((prev) => !prev)}
                    aria-label={user.displayName || 'Cuenta'}
                    className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-[#ef8606] bg-white dark:bg-[#181d27] cursor-pointer"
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
                  <div className="absolute top-11 right-0 z-30 w-64 rounded-2xl border border-[#e4e7ec] bg-white p-3 shadow-lg dark:border-[#242a36] dark:bg-[#141820]">
                    <p className="truncate text-xs font-bold text-[#111318] dark:text-white">
                      {user.displayName || user.email}
                    </p>
                    <p className="truncate text-[11px] text-[#6b7280] dark:text-[#9ca3af]">
                      {user.email}
                    </p>

                    {/* Theme Selector in Account Menu */}
                    <div className="mt-2.5 border-t border-[#eef0f4] pt-2.5 dark:border-[#242a36]">
                      <p className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-[#6b7280] dark:text-[#9ca3af]">
                        {t.themeLabel}
                      </p>
                      <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#f6f7f9] p-1 dark:bg-[#0b0d11]">
                        {(
                          [
                            { key: 'auto', label: t.themeAuto, Icon: Monitor },
                            { key: 'light', label: t.themeLight, Icon: Sun },
                            { key: 'dark', label: t.themeDark, Icon: Moon },
                          ] as const
                        ).map(({ key, label, Icon }) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => onSetThemeMode(key)}
                            className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                              themeMode === key
                                ? 'bg-[#111318] text-white dark:bg-[#ef8606]'
                                : 'text-[#4b5563] hover:text-[#111318] dark:text-[#9ca3af] dark:hover:text-white'
                            }`}
                          >
                            <Icon size={12} />
                            <span>{label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-2.5 space-y-1 border-t border-[#eef0f4] pt-2 dark:border-[#242a36]">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowAccountMenu(false);
                            setShowAnalyticsModal(true);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-[#111318] hover:bg-[#f6f7f9] dark:text-[#f3f4f6] dark:hover:bg-[#1e2430] cursor-pointer"
                        >
                          <BarChart3 size={14} className="text-[#ef8606]" />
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
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-[#111318] hover:bg-[#f6f7f9] dark:text-[#f3f4f6] dark:hover:bg-[#1e2430] cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <RefreshCw
                            size={14}
                            className={checkingUpdate ? 'animate-spin text-[#0d9488]' : 'text-[#0d9488] dark:text-[#2dd4bf]'}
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
                        <span className="text-[10px] font-medium text-[#6b7280] dark:text-[#9ca3af]">
                          v{appVersion}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAccountMenu(false);
                          void signOutUser();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 cursor-pointer"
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
          className="fixed bottom-20 left-1/2 z-50 flex w-[92%] max-w-md -translate-x-1/2 items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 shadow-lg dark:border-red-900/50 dark:bg-red-950/90 dark:text-red-200"
        >
          <span className="flex-1 leading-relaxed">{authError}</span>
          <button
            type="button"
            onClick={clearAuthError}
            aria-label={t.closeLabel}
            className="shrink-0 rounded-full p-0.5 text-red-500 hover:bg-red-100 dark:text-red-300 dark:hover:bg-red-900/50 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {!splashDone && (
        <StartupSplash onFinish={() => setSplashDone(true)} />
      )}
      <PWAInstallPromptModal lang={lang} canShow={splashDone} />
      <PWAUpdateBanner lang={lang} isTabsView={route.screen === 'tabs'} />
      <OfflineIndicator lang={lang} />
      <Analytics />
    </>
  );
}

const LARGE_TEXT_STORAGE_KEY = 'motupe360_large_text';
const THEME_STORAGE_KEY = 'motupe360_theme';

function getInitialThemeMode(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'auto') return saved;
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

export function App() {
  const [lang, setLang] = useState<Language>(() => getInitialLanguage());
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => getInitialThemeMode());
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

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const isDark =
        themeMode === 'dark' || (themeMode === 'auto' && mediaQuery.matches);
      document.documentElement.classList.toggle('dark', isDark);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', isDark ? '#0b0d11' : '#ffffff');
      }
    };

    applyTheme();
    mediaQuery.addEventListener('change', applyTheme);
    return () => mediaQuery.removeEventListener('change', applyTheme);
  }, [themeMode]);

  const handleSetThemeMode = useCallback((mode: ThemeMode) => {
    setThemeMode(mode);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleCycleTheme = useCallback(() => {
    const order: ThemeMode[] = ['auto', 'light', 'dark'];
    const next = order[(order.indexOf(themeMode) + 1) % order.length];
    handleSetThemeMode(next);
  }, [themeMode, handleSetThemeMode]);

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
        themeMode={themeMode}
        onSetThemeMode={handleSetThemeMode}
        onCycleTheme={handleCycleTheme}
      />
    </AuthProvider>
  );
}

export default App;
