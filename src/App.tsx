import { Analytics } from '@vercel/analytics/react';
import {
  BarChart3,
  Bookmark,
  Check,
  ChevronDown,
  LocateFixed,
  LogIn,
  LogOut,
  MapPin,
  Monitor,
  Moon,
  RefreshCw,
  SlidersHorizontal,
  Sun,
  Type,
  X,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomTabBar, TabKey } from './components/BottomTabBar';
import { CityComingSoonScreen } from './components/CityComingSoonScreen';
import { CitySwitchModal } from './components/CitySwitchModal';
import { MiniMusicPlayer } from './components/MiniMusicPlayer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PWAInstallPromptModal } from './components/PWAInstallPromptModal';
import { PWAUpdateBanner } from './components/PWAUpdateBanner';
import { AuthProvider, useAuth } from './context/AuthContext';
import { MusicProvider } from './context/MusicContext';
import {
  getCityById,
  getCitySubtitle,
  getNextUpcomingCityEvent,
  getSavedActiveCityId,
  saveActiveCityId,
  useAllCities,
} from './data/cities';
import { getInitialLanguage, Language, saveLanguage, uiText } from './i18n/translations';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { trackVisit, VisitScreen } from './utils/analytics';
import {
  countCity360Views,
  GeoCoords,
  hasCity360Views,
  haversineKm,
  useAllPlaces,
} from './utils/customPlaces';
import { usePWAUpdate } from './utils/pwaUpdates';
import type { ThemeMode } from './types/app';

const ExploreScreen = lazy(() =>
  import('./screens/ExploreScreen').then((m) => ({ default: m.ExploreScreen }))
);
const MapScreen = lazy(() =>
  import('./screens/MapScreen').then((m) => ({ default: m.MapScreen }))
);
const CommunityScreen = lazy(() =>
  import('./screens/CommunityScreen').then((m) => ({ default: m.CommunityScreen }))
);
const BusinessesScreen = lazy(() =>
  import('./screens/BusinessesScreen').then((m) => ({ default: m.BusinessesScreen }))
);
const AboutMotupeScreen = lazy(() =>
  import('./screens/AboutMotupeScreen').then((m) => ({ default: m.AboutMotupeScreen }))
);
const GalleryScreen = lazy(() =>
  import('./screens/GalleryScreen').then((m) => ({ default: m.GalleryScreen }))
);
const Photo360Screen = lazy(() =>
  import('./screens/Photo360Screen').then((m) => ({ default: m.Photo360Screen }))
);
const AnalyticsModal = lazy(() =>
  import('./components/AnalyticsModal').then((m) => ({ default: m.AnalyticsModal }))
);
const QRCodeModal = lazy(() =>
  import('./components/QRCodeModal').then((m) => ({ default: m.QRCodeModal }))
);

function ScreenLoaderFallback() {
  return (
    <div className="flex min-h-[60dvh] items-center justify-center bg-[#F7F6F2] dark:bg-[#161517]">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#FF5412] border-t-transparent dark:border-[#f3cf1f] dark:border-t-transparent" />
    </div>
  );
}

type AppRoute =
  | { screen: 'welcome' }
  | { screen: 'tabs'; tab: TabKey; sharedPhotoId?: string; highlightedBizId?: string }
  | { screen: 'photo360'; placeId: string; returnTab: TabKey };

function parseAppRoute(): AppRoute {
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
    const params = new URLSearchParams(queryString || '');
    const highlightedBizId = params.get('biz') || undefined;
    return { screen: 'tabs', tab: 'businesses', highlightedBizId };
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

  // Direct clean OpenGraph share paths served by Vercel/Express
  const pathname = window.location.pathname || '/';
  if (pathname.startsWith('/share/place/')) {
    const placeId = decodeURIComponent(pathname.slice('/share/place/'.length).replace(/\/+$/, ''));
    if (placeId) {
      return { screen: 'photo360', placeId, returnTab: 'explore' };
    }
  }
  if (pathname.startsWith('/share/community/')) {
    const sharedPhotoId =
      decodeURIComponent(pathname.slice('/share/community/'.length).replace(/\/+$/, '')) ||
      undefined;
    return { screen: 'tabs', tab: 'community', sharedPhotoId };
  }
  if (pathname.startsWith('/share/business/')) {
    const highlightedBizId =
      decodeURIComponent(pathname.slice('/share/business/'.length).replace(/\/+$/, '')) ||
      undefined;
    return { screen: 'tabs', tab: 'businesses', highlightedBizId };
  }

  // Deep-link city URL param (e.g. /?city=lima or #/explore?city=cusco)
  const searchParams = new URLSearchParams(window.location.search || '');
  const requestedCityParam = (
    searchParams.get('city') ||
    new URLSearchParams(queryString || '').get('city') ||
    ''
  )
    .trim()
    .toLowerCase();
  if (
    requestedCityParam &&
    /^[a-z0-9_-]{2,40}$/.test(requestedCityParam) &&
    pathname === '/' &&
    !hashPath
  ) {
    return { screen: 'tabs', tab: 'explore' };
  }

  return { screen: 'welcome' };
}

function getInitialCityIdFromUrlOrStorage(): string {
  try {
    const rawHash = window.location.hash.replace(/^#/, '');
    const [, hashQuery] = rawHash.split('?');
    const fromUrl = (
      new URLSearchParams(window.location.search || '').get('city') ||
      new URLSearchParams(hashQuery || '').get('city') ||
      ''
    )
      .trim()
      .toLowerCase();
    if (fromUrl && /^[a-z0-9_-]{2,40}$/.test(fromUrl)) {
      saveActiveCityId(fromUrl);
      return fromUrl;
    }
  } catch {
    // ignore URL parsing errors
  }
  return getSavedActiveCityId();
}

function AppContent({
  lang,
  onChangeLang,
  largeText,
  onToggleLargeText,
  theme,
  resolvedTheme,
  onToggleTheme,
  onChangeTheme,
}: {
  lang: Language;
  onChangeLang: (nextLang: Language) => void;
  largeText: boolean;
  onToggleLargeText: () => void;
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  onToggleTheme: () => void;
  onChangeTheme: (nextTheme: ThemeMode) => void;
}) {
  const [route, setRoute] = useState<AppRoute>(() => parseAppRoute());
  const allCities = useAllCities();
  const [activeCityId, setActiveCityId] = useState<string>(() => getInitialCityIdFromUrlOrStorage());
  const [showCityMenu, setShowCityMenu] = useState(false);
  const [suggestedCityId, setSuggestedCityId] = useState<string | null>(null);
  const [detectingCityGps, setDetectingCityGps] = useState(false);
  const [cityToast, setCityToast] = useState<string | null>(null);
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
  const { allPlaces } = useAllPlaces();
  const activeCity = useMemo(
    () => allCities.find((c) => c.id === activeCityId) ?? getCityById(activeCityId),
    [allCities, activeCityId]
  );
  const suggestedCity = useMemo(
    () => (suggestedCityId ? allCities.find((c) => c.id === suggestedCityId) ?? null : null),
    [allCities, suggestedCityId]
  );
  const enabledCities = useMemo(
    () => allCities.filter((c) => hasCity360Views(allPlaces, c.id)),
    [allCities, allPlaces]
  );
  const activeCityHas360 = useMemo(
    () => hasCity360Views(allPlaces, activeCityId),
    [allPlaces, activeCityId]
  );
  const suggestedCityHas360 = useMemo(
    () => (suggestedCity ? hasCity360Views(allPlaces, suggestedCity.id) : true),
    [allPlaces, suggestedCity]
  );

  const lastAutoGeoCheckRef = useRef(0);

  const showBriefCityToast = useCallback((msg: string) => {
    setCityToast(msg);
    window.setTimeout(() => {
      setCityToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const handleSelectCity = useCallback(
    (nextCityId: string) => {
      setActiveCityId(nextCityId);
      saveActiveCityId(nextCityId);
      setShowCityMenu(false);
      setSuggestedCityId(null);
      try {
        window.sessionStorage.removeItem(CITY_SWITCH_DISMISSED_KEY);
      } catch {
        // ignore storage errors
      }
      if (nextCityId !== 'motupe' && route.screen === 'tabs' && route.tab === 'businesses') {
        if (window.location.pathname !== '/') {
          window.history.replaceState(null, '', '/');
        }
        window.location.hash = '/explore';
        setRoute({ screen: 'tabs', tab: 'explore' });
      }
    },
    [route]
  );

  const handleAcceptSuggestedCity = useCallback(
    (nextCityId: string) => {
      const targetCity = allCities.find((c) => c.id === nextCityId) ?? getCityById(nextCityId);
      handleSelectCity(nextCityId);
      showBriefCityToast(t.citySwitchedToast.replace('{city}', targetCity.shortName));
      if (route.screen === 'welcome') {
        setIsTourActive(false);
        setShowAccountMenu(false);
        setShowPrefsMenu(false);
        setShowCityMenu(false);
        if (window.location.pathname !== '/') {
          window.history.replaceState(null, '', '/');
        }
        window.location.hash = '/explore';
        setRoute({ screen: 'tabs', tab: 'explore' });
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [allCities, handleSelectCity, route.screen, showBriefCityToast, t.citySwitchedToast]
  );

  const handleDismissSuggestedCity = useCallback((cityId: string) => {
    setSuggestedCityId(null);
    try {
      window.sessionStorage.setItem(CITY_SWITCH_DISMISSED_KEY, cityId);
    } catch {
      // ignore storage errors
    }
  }, []);

  const checkCoordsForCitySwitch = useCallback(
    (coords: GeoCoords, manual = false) => {
      const closestMatch = allCities
        .map((city) => ({
          city,
          distKm: haversineKm(coords, city.center),
        }))
        .filter((entry) => entry.distKm <= entry.city.radiusKm)
        .sort((a, b) => a.distKm - b.distKm)[0];

      if (closestMatch && closestMatch.city.id !== activeCityId) {
        if (!manual) {
          try {
            if (window.sessionStorage.getItem(CITY_SWITCH_DISMISSED_KEY) === closestMatch.city.id) {
              return;
            }
          } catch {
            // ignore storage errors
          }
        } else {
          try {
            window.sessionStorage.removeItem(CITY_SWITCH_DISMISSED_KEY);
          } catch {
            // ignore storage errors
          }
        }
        setSuggestedCityId(closestMatch.city.id);
        setShowCityMenu(false);
        return;
      }

      if (manual) {
        setShowCityMenu(false);
        showBriefCityToast(t.cityNoDetectedChange);
      }
    },
    [allCities, activeCityId, showBriefCityToast, t.cityNoDetectedChange]
  );

  const handleManualDetectCity = useCallback(() => {
    if (!('geolocation' in navigator)) {
      showBriefCityToast(t.nearMeErrorUnavailable);
      return;
    }
    setDetectingCityGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDetectingCityGps(false);
        checkCoordsForCitySwitch(
          {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          },
          true
        );
      },
      () => {
        setDetectingCityGps(false);
        showBriefCityToast(t.nearMeErrorDenied);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, [checkCoordsForCitySwitch, showBriefCityToast, t.nearMeErrorDenied, t.nearMeErrorUnavailable]);

  // Silent proximity check on app open and when returning from background (if GPS permission already granted)
  useEffect(() => {
    if (
      route.screen === 'photo360' ||
      !('geolocation' in navigator) ||
      !('permissions' in navigator)
    ) {
      return;
    }
    let cancelled = false;

    const runSilentCheck = (forceThrottleBypass = false) => {
      const now = Date.now();
      if (!forceThrottleBypass && now - lastAutoGeoCheckRef.current < 90_000) {
        return;
      }
      lastAutoGeoCheckRef.current = now;

      void navigator.permissions
        .query({ name: 'geolocation' })
        .then((status) => {
          if (cancelled || status.state !== 'granted') return;
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              if (cancelled) return;
              checkCoordsForCitySwitch(
                {
                  latitude: pos.coords.latitude,
                  longitude: pos.coords.longitude,
                },
                false
              );
            },
            () => {
              // ignore silent background errors
            },
            { maximumAge: 60_000, timeout: 8000 }
          );
        })
        .catch(() => {
          // ignore permissions API errors on unsupported browsers
        });
    };

    runSilentCheck(false);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        runSilentCheck(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [route.screen, checkCoordsForCitySwitch]);

  useEffect(() => {
    const syncRoute = () => {
      setRoute(parseAppRoute());
    };
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  useEffect(() => {
    if (route.screen === 'tabs' && route.tab === 'businesses' && activeCityId !== 'motupe') {
      setActiveCityId('motupe');
      saveActiveCityId('motupe');
    }
  }, [route, activeCityId]);

  // Daily check for opted-in local festivity notifications (today or tomorrow)
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return;
    }
    try {
      if (window.localStorage.getItem('peru360_festivity_alerts') !== '1') return;
      const todayKey = new Date().toISOString().slice(0, 10);
      const lastKey = `${todayKey}:${activeCity.id}`;
      if (window.localStorage.getItem('peru360_last_festivity_notif') === lastKey) return;
      const nextEv = getNextUpcomingCityEvent(activeCity.events);
      if (nextEv && nextEv.daysUntil <= 1) {
        window.localStorage.setItem('peru360_last_festivity_notif', lastKey);
        new Notification(`${activeCity.name} · Perú en 360°`, {
          body: `${nextEv.daysUntil === 0 ? t.calendarToday : t.calendarTomorrow} ${nextEv.title[lang]}`,
          icon: '/pwa-192x192.png',
        });
      }
    } catch {
      // ignore storage/notification restrictions
    }
  }, [activeCity.id, activeCity.name, activeCity.events, lang, t.calendarToday, t.calendarTomorrow]);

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
    setShowCityMenu(false);
    if (window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/');
    }
    window.location.hash = `/${tab}`;
    setRoute({ screen: 'tabs', tab });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigateToPlace = useCallback((placeId: string, returnTab: TabKey) => {
    setShowAccountMenu(false);
    setShowPrefsMenu(false);
    setShowCityMenu(false);
    if (window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/');
    }
    window.location.hash = `/place/${encodeURIComponent(placeId)}`;
    setRoute({ screen: 'photo360', placeId, returnTab });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return (
    <MusicProvider activeCityId={activeCityId}>
      {route.screen === 'welcome' && (
        <WelcomeScreen
          onEnterGallery={() => navigateToTab('explore')}
          largeText={largeText}
          onToggleLargeText={onToggleLargeText}
          lang={lang}
          onChangeLang={onChangeLang}
          theme={theme}
          resolvedTheme={resolvedTheme}
          onToggleTheme={onToggleTheme}
        />
      )}

      {route.screen === 'photo360' && (
        <Suspense fallback={<ScreenLoaderFallback />}>
          <Photo360Screen
            placeId={route.placeId}
            onBack={() => navigateToTab(route.returnTab)}
            onSelectPlace={(id) => navigateToPlace(id, route.returnTab)}
            lang={lang}
            onChangeLang={onChangeLang}
            isTourActive={isTourActive}
            onSetTourActive={setIsTourActive}
          />
        </Suspense>
      )}

      {route.screen === 'tabs' && (
        <div className="min-h-[100dvh] bg-[#F7F6F2] text-[#161517] dark:bg-[#161517] dark:text-[#F7F6F2] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
          <header className="sticky top-0 z-20 border-b border-[#E2DFE7] bg-white/95 dark:border-[#2A2830] dark:bg-[#161517]/95 pt-[env(safe-area-inset-top)] backdrop-blur-md shadow-[0_4px_20px_rgba(22,21,23,0.06)] dark:shadow-[0_4px_20px_rgba(0,0,0,0.35)]">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3.5 py-2.5 sm:px-6">
              <div className="relative flex min-w-0 items-center gap-2 sm:gap-2.5">
                <button
                  type="button"
                  onClick={() => navigateToTab('explore')}
                  aria-label="Perú en 360°"
                  className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E2DFE7] bg-white p-0.5 shadow-xs dark:border-[#34313A] sm:h-11 sm:w-11 cursor-pointer"
                >
                  <img
                    src="/assets/aistudio/1796369095407_0b722a82.jpg"
                    alt="Perú en 360°"
                    className="h-full w-full object-contain"
                  />
                </button>
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => navigateToTab('explore')}
                    className="block text-left font-display text-[15px] leading-none font-bold tracking-tight whitespace-nowrap text-[#161517] dark:text-[#F7F6F2] sm:text-xl cursor-pointer"
                  >
                    Perú en{' '}
                    <span className="inline-block rounded-md bg-[#161517] px-1.5 py-0.5 text-[#f3cf1f] dark:bg-transparent dark:px-0 dark:py-0">
                      360°
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPrefsMenu(false);
                      setShowAccountMenu(false);
                      setShowCityMenu((prev) => !prev);
                    }}
                    aria-expanded={showCityMenu}
                    aria-label={t.citySelectorTitle}
                    className="mt-0.5 inline-flex items-center gap-1 rounded-md px-1 py-0.5 -ml-1 text-[11px] leading-tight font-semibold tracking-wide whitespace-nowrap text-[#4A4752] transition-colors hover:bg-[#EFECE6] hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:bg-[#1F1E22] dark:hover:text-[#f3cf1f] cursor-pointer"
                  >
                    <MapPin size={11} className="shrink-0 text-[#FF5412] dark:text-[#f3cf1f]" />
                    <span>{activeCity.shortName}</span>
                    <span className="hidden sm:inline text-[#6F6A7A] dark:text-[#948F9E]">
                      · {getCitySubtitle(activeCity, lang)}
                    </span>
                    <ChevronDown
                      size={12}
                      className={`shrink-0 transition-transform ${showCityMenu ? 'rotate-180 text-[#FF5412] dark:text-[#f3cf1f]' : ''}`}
                    />
                  </button>
                </div>

                {showCityMenu && (
                  <div className="absolute top-12 left-0 z-30 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#E2DFE7] bg-white p-2.5 shadow-[0_14px_34px_rgba(22,21,23,0.14)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_12px_32px_rgba(0,0,0,0.55)]">
                    <div className="flex items-center justify-between px-2 py-1">
                      <span className="text-[11px] font-bold tracking-wide text-[#6F6A7A] dark:text-[#948F9E] uppercase">
                        {t.citySelectorTitle}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowCityMenu(false)}
                        aria-label={t.closeLabel}
                        className="rounded-lg p-1 text-[#4A4752] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C] cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </div>

                    <div className="mt-1 max-h-64 space-y-1 overflow-y-auto pr-0.5">
                      {allCities.map((city) => {
                        const selected = city.id === activeCityId;
                        const viewCount = countCity360Views(allPlaces, city.id);
                        return (
                          <button
                            key={city.id}
                            type="button"
                            onClick={() => handleSelectCity(city.id)}
                            className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                              selected
                                ? 'border border-[#FF5412] bg-[#FFF5F2] dark:bg-[#2A2426]'
                                : 'border border-transparent hover:bg-[#EFECE6] dark:hover:bg-[#28262C]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-1.5">
                                  <span className="truncate text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                                    {city.name}
                                  </span>
                                  <span className="truncate text-[10px] font-semibold text-[#6F6A7A] dark:text-[#948F9E]">
                                    · {city.department}
                                  </span>
                                </div>
                                <span
                                  className={`shrink-0 text-[10px] font-bold tabular-nums ${
                                    viewCount > 0
                                      ? 'text-[#D92D4C] dark:text-[#f3cf1f]'
                                      : 'text-[#6F6A7A] dark:text-[#948F9E]'
                                  }`}
                                >
                                  {viewCount > 0 ? `${viewCount} · 360°` : t.cityStatusSoonLabel}
                                </span>
                              </div>
                              <p className="truncate text-[11px] text-[#4A4752] dark:text-[#C6C2CE]">
                                {city.tagline[lang]}
                              </p>
                            </div>
                            {selected && (
                              <Check size={14} className="shrink-0 text-[#FF5412] dark:text-[#f3cf1f]" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-2 border-t border-[#ECE8F0] dark:border-[#34313A] pt-2">
                      <button
                        type="button"
                        disabled={detectingCityGps}
                        onClick={handleManualDetectCity}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-3 py-2 text-xs font-bold text-white transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
                      >
                        <LocateFixed
                          size={14}
                          className={
                            detectingCityGps ? 'animate-spin text-[#f3cf1f]' : 'text-[#f3cf1f]'
                          }
                        />
                        <span>
                          {detectingCityGps ? t.cityDetectingGps : t.cityDetectGpsBtn}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="relative flex shrink-0 items-center gap-1.5 sm:gap-2">
                {/* Desktop / tablet expanded controls */}
                <div className="hidden sm:flex items-center gap-2">
                  <div className="flex items-center rounded-xl border border-[#E2DFE7] bg-[#EFECE6] p-0.5 text-[11px] font-bold dark:border-[#34313A] dark:bg-[#1F1E22]">
                    <button
                      type="button"
                      onClick={() => onChangeLang('es')}
                      className={`rounded-lg px-2.5 py-1 whitespace-nowrap transition-colors cursor-pointer ${
                        lang === 'es'
                          ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                          : 'text-[#4A4752] hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:text-[#F7F6F2]'
                      }`}
                    >
                      ES
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeLang('en')}
                      className={`rounded-lg px-2.5 py-1 whitespace-nowrap transition-colors cursor-pointer ${
                        lang === 'en'
                          ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                          : 'text-[#4A4752] hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:text-[#F7F6F2]'
                      }`}
                    >
                      EN
                    </button>
                  </div>

                  <PWAInstallButton variant="compact" lang={lang} />

                  <button
                    type="button"
                    onClick={onToggleTheme}
                    aria-label={
                      theme === 'auto'
                        ? t.themeToggleToLight
                        : theme === 'light'
                          ? t.themeToggleToDark
                          : t.themeToggleToAuto
                    }
                    title={`${t.themeLabel}: ${
                      theme === 'auto'
                        ? t.themeAuto
                        : theme === 'light'
                          ? t.themeLight
                          : t.themeDark
                    }`}
                    className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-2.5 text-[11px] font-bold text-[#161517] transition-colors hover:border-[#FF5412]/50 hover:bg-[#E5E0D6] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#f3cf1f] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#28262C] cursor-pointer"
                  >
                    {theme === 'auto' ? (
                      <Monitor size={15} />
                    ) : theme === 'dark' ? (
                      <Moon size={15} />
                    ) : (
                      <Sun size={15} />
                    )}
                    <span className="hidden md:inline">
                      {theme === 'auto'
                        ? t.themeAuto
                        : theme === 'dark'
                          ? t.themeDark
                          : t.themeLight}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleLargeText}
                    aria-pressed={largeText}
                    aria-label={largeText ? t.textSizeNormal : t.textSizeLarge}
                    title={largeText ? t.textSizeNormal : t.textSizeLarge}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                      largeText
                        ? 'border-[#E5BD0F] bg-[#f3cf1f] text-[#161517]'
                        : 'border-[#E2DFE7] bg-[#EFECE6] text-[#161517] hover:border-[#FF5412]/50 hover:bg-[#E5E0D6] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2]'
                    }`}
                  >
                    <Type
                      size={15}
                      className={largeText ? 'text-[#161517]' : 'text-[#161517] dark:text-[#f3cf1f]'}
                    />
                  </button>
                </div>

                {/* Mobile quick theme toggle */}
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={
                    theme === 'auto'
                      ? t.themeToggleToLight
                      : theme === 'light'
                        ? t.themeToggleToDark
                        : t.themeToggleToAuto
                  }
                  title={`${t.themeLabel}: ${
                    theme === 'auto'
                      ? t.themeAuto
                      : theme === 'light'
                        ? t.themeLight
                        : t.themeDark
                  }`}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2DFE7] bg-[#EFECE6] text-[#161517] transition-colors hover:bg-[#E5E0D6] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#f3cf1f] sm:hidden cursor-pointer"
                >
                  {theme === 'auto' ? (
                    <Monitor size={15} />
                  ) : theme === 'dark' ? (
                    <Moon size={15} />
                  ) : (
                    <Sun size={15} />
                  )}
                </button>

                {/* Mobile grouped preferences button (language, text size, install) */}
                <button
                  type="button"
                  onClick={() => {
                    setShowCityMenu(false);
                    setShowAccountMenu(false);
                    setShowPrefsMenu((prev) => !prev);
                  }}
                  aria-expanded={showPrefsMenu}
                  aria-label={t.headerPrefsAria}
                  title={t.headerPrefsAria}
                  className={`flex h-9 items-center gap-1 rounded-xl border px-2 text-[11px] font-bold transition-colors sm:hidden cursor-pointer ${
                    showPrefsMenu || largeText
                      ? 'border-[#E5BD0F] bg-[#f3cf1f] text-[#161517]'
                      : 'border-[#E2DFE7] bg-[#EFECE6] text-[#161517] hover:border-[#FF5412]/50 dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60'
                  }`}
                >
                  <SlidersHorizontal
                    size={13}
                    className={
                      showPrefsMenu || largeText
                        ? 'text-[#161517]'
                        : 'text-[#FF5412] dark:text-[#f3cf1f]'
                    }
                  />
                  <span>{lang.toUpperCase()}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowCityMenu(false);
                    setShowPrefsMenu(false);
                    setShowAccountMenu(false);
                    navigateToTab('gallery');
                  }}
                  aria-label={t.tabSaved}
                  title={t.tabSaved}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                    route.tab === 'gallery'
                      ? 'border-[#E5BD0F] bg-[#f3cf1f] text-[#161517]'
                      : 'border-[#E2DFE7] bg-[#EFECE6] text-[#4A4752] hover:border-[#FF5412]/50 hover:text-[#161517] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2]'
                  }`}
                >
                  <Bookmark size={15} className={route.tab === 'gallery' ? 'text-[#161517]' : ''} />
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowAnalyticsModal(true)}
                    className="hidden sm:flex h-9 items-center gap-1.5 rounded-xl border border-[#161517] bg-[#161517] px-3 text-xs font-semibold text-[#f3cf1f] whitespace-nowrap shrink-0 transition-colors hover:bg-[#f3cf1f] hover:text-[#161517] dark:border-[#f3cf1f]/50 dark:bg-[#1F1E22] cursor-pointer"
                  >
                    <BarChart3 size={14} />
                    <span>{t.adminPanelLabel}</span>
                  </button>
                )}

                {!user ? (
                  <button
                    type="button"
                    disabled={isSigningIn}
                    onClick={() => {
                      setShowCityMenu(false);
                      setShowPrefsMenu(false);
                      void signInWithGoogle();
                    }}
                    className="flex h-9 items-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-2.5 text-xs font-semibold text-[#161517] whitespace-nowrap shrink-0 transition-colors hover:border-[#FF5412]/50 hover:bg-[#E5E0D6] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#28262C] sm:px-3 cursor-pointer"
                  >
                    <LogIn size={13} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                    <span>{t.signInLabel}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCityMenu(false);
                      setShowPrefsMenu(false);
                      setShowAccountMenu((prev) => !prev);
                    }}
                    aria-label={user.displayName || 'Cuenta'}
                    className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 border-[#f3cf1f] bg-[#161517] cursor-pointer"
                  >
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName || 'Usuario'}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-xs font-bold text-[#f3cf1f]">
                        {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                      </span>
                    )}
                  </button>
                )}

                {showPrefsMenu && (
                  <div className="absolute top-11 right-0 z-30 w-60 rounded-2xl border border-[#E2DFE7] bg-white p-3.5 shadow-[0_12px_30px_rgba(22,21,23,0.14)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_8px_24px_rgba(0,0,0,0.45)] sm:hidden">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                        {t.headerLanguageLabel}
                      </span>
                      <div className="flex items-center rounded-xl border border-[#E2DFE7] bg-[#EFECE6] p-0.5 text-[11px] font-bold dark:border-[#34313A] dark:bg-[#161517]">
                        <button
                          type="button"
                          onClick={() => onChangeLang('es')}
                          className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                            lang === 'es'
                              ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                              : 'text-[#4A4752] hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:text-[#F7F6F2]'
                          }`}
                        >
                          ES
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeLang('en')}
                          className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                            lang === 'en'
                              ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                              : 'text-[#4A4752] hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:text-[#F7F6F2]'
                          }`}
                        >
                          EN
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#ECE8F0] dark:border-[#34313A] pt-2.5">
                      <span className="text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                        {t.themeLabel}
                      </span>
                      <div className="flex items-center rounded-xl border border-[#E2DFE7] bg-[#EFECE6] p-0.5 text-[11px] font-bold dark:border-[#34313A] dark:bg-[#161517]">
                        <button
                          type="button"
                          onClick={() => onChangeTheme('auto')}
                          title={t.themeAuto}
                          aria-label={t.themeAuto}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 transition-colors cursor-pointer ${
                            theme === 'auto'
                              ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                              : 'text-[#4A4752] hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:text-[#F7F6F2]'
                          }`}
                        >
                          <Monitor size={12} />
                          <span>{t.themeAuto}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeTheme('light')}
                          title={t.themeLight}
                          aria-label={t.themeLight}
                          className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                            theme === 'light'
                              ? 'bg-[#f3cf1f] text-[#161517]'
                              : 'text-[#4A4752] hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:text-[#F7F6F2]'
                          }`}
                        >
                          <Sun size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeTheme('dark')}
                          title={t.themeDark}
                          aria-label={t.themeDark}
                          className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                            theme === 'dark'
                              ? 'bg-[#161517] text-[#f3cf1f] ring-1 ring-[#f3cf1f]/60'
                              : 'text-[#4A4752] hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:text-[#F7F6F2]'
                          }`}
                        >
                          <Moon size={12} />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#ECE8F0] dark:border-[#34313A] pt-2.5">
                      <span className="text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                        {t.headerTextSizeLabel}
                      </span>
                      <button
                        type="button"
                        onClick={onToggleLargeText}
                        aria-pressed={largeText}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                          largeText
                            ? 'border-[#E5BD0F] bg-[#f3cf1f] text-[#161517]'
                            : 'border-[#E2DFE7] bg-[#EFECE6] text-[#161517] hover:border-[#FF5412]/50 dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60'
                        }`}
                      >
                        <Type
                          size={13}
                          className={largeText ? 'text-[#161517]' : 'text-[#FF5412] dark:text-[#f3cf1f]'}
                        />
                        <span>{largeText ? t.textSizeLarge : t.textSizeNormal}</span>
                      </button>
                    </div>

                    <div className="mt-2.5 flex flex-col gap-2 border-t border-[#ECE8F0] dark:border-[#34313A] pt-2.5 empty:hidden">
                      <PWAInstallButton variant="compact" lang={lang} />
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowPrefsMenu(false);
                            setShowAnalyticsModal(true);
                          }}
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-3 py-2 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
                        >
                          <BarChart3 size={14} className="text-[#f3cf1f]" />
                          <span>{t.adminPanelLabel}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {showAccountMenu && user && (
                  <div className="absolute top-11 right-0 z-30 w-64 rounded-2xl border border-[#E2DFE7] bg-white p-3 shadow-[0_12px_30px_rgba(22,21,23,0.14)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
                    <p className="truncate text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                      {user.displayName || user.email}
                    </p>
                    <p className="truncate text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                      {user.email}
                    </p>

                    <div className="mt-2.5 space-y-1 border-t border-[#ECE8F0] dark:border-[#34313A] pt-2">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowAccountMenu(false);
                            setShowAnalyticsModal(true);
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#161517] hover:bg-[#EFECE6] dark:text-[#F7F6F2] dark:hover:bg-[#28262C] cursor-pointer"
                        >
                          <BarChart3 size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                          <span>{t.adminPanelLabel}</span>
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
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#161517] hover:bg-[#EFECE6] dark:text-[#F7F6F2] dark:hover:bg-[#28262C] cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <RefreshCw
                            size={14}
                            className={
                              checkingUpdate
                                ? 'animate-spin text-[#FF5412] dark:text-[#f3cf1f]'
                                : 'text-[#FF5412] dark:text-[#f3cf1f]'
                            }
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
                        <span className="text-[10px] font-medium tabular-nums text-[#6F6A7A] dark:text-[#948F9E]">
                          v{appVersion}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAccountMenu(false);
                          void signOutUser();
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/15 cursor-pointer"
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

          {!activeCityHas360 &&
          route.tab !== 'gallery' &&
          !route.sharedPhotoId &&
          !route.highlightedBizId ? (
            <CityComingSoonScreen
              city={activeCity}
              enabledCities={enabledCities}
              lang={lang}
              onSelectCity={handleSelectCity}
              onOpenCitySelector={() => setShowCityMenu(true)}
            />
          ) : (
            <>
              <Suspense fallback={<ScreenLoaderFallback />}>
                {route.tab === 'explore' && (
                  <ExploreScreen
                    onSelectPlace={(place) => navigateToPlace(place.id, 'explore')}
                    lang={lang}
                    activeCityId={activeCityId}
                    onSelectCity={handleSelectCity}
                    onDetectedLocation={(coords) => checkCoordsForCitySwitch(coords, false)}
                    onOpenAbout={() => navigateToTab('about')}
                  />
                )}
                {route.tab === 'map' && (
                  <MapScreen
                    onSelectPlace={(place) => navigateToPlace(place.id, 'map')}
                    lang={lang}
                    activeCityId={activeCityId}
                    onSelectCity={handleSelectCity}
                    onDetectedLocation={(coords) => checkCoordsForCitySwitch(coords, false)}
                  />
                )}
                {route.tab === 'community' && (
                  <CommunityScreen
                    lang={lang}
                    activeCityId={activeCityId}
                    onSelectCity={handleSelectCity}
                    highlightedPhotoId={route.sharedPhotoId}
                  />
                )}
                {route.tab === 'businesses' && (
                  <BusinessesScreen
                    lang={lang}
                    activeCityId={activeCityId}
                    onSelectCity={handleSelectCity}
                    highlightedBizId={route.highlightedBizId}
                  />
                )}
                {route.tab === 'about' && (
                  <AboutMotupeScreen
                    onExplore={() => navigateToTab('explore')}
                    onOpenAppQR={() => setShowAppQRModal(true)}
                    lang={lang}
                    activeCityId={activeCityId}
                  />
                )}
                {route.tab === 'gallery' && (
                  <GalleryScreen
                    onSelectPlaceId={(id) => navigateToPlace(id, 'gallery')}
                    lang={lang}
                  />
                )}
              </Suspense>
              <BottomTabBar
                activeTab={route.tab}
                onSelectTab={navigateToTab}
                lang={lang}
                cityLabel={activeCity.shortName}
                activeCityId={activeCityId}
              />
            </>
          )}
        </div>
      )}

      {showAppQRModal && (
        <Suspense fallback={null}>
          <QRCodeModal
            isOpen={showAppQRModal}
            onClose={() => setShowAppQRModal(false)}
            url={`${window.location.origin}/`}
            label={t.qrAppLabel}
            lang={lang}
          />
        </Suspense>
      )}

      {showAnalyticsModal && (
        <Suspense fallback={null}>
          <AnalyticsModal
            isOpen={showAnalyticsModal}
            onClose={() => setShowAnalyticsModal(false)}
            lang={lang}
            activeCityId={activeCityId}
          />
        </Suspense>
      )}

      {authError && route.screen !== 'photo360' && (
        <div
          role="alert"
          className="fixed bottom-20 left-1/2 z-50 flex w-[92%] max-w-md -translate-x-1/2 items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-700 shadow-2xl dark:border-red-500/40 dark:bg-[#1F1E22] dark:text-red-300"
        >
          <span className="flex-1 leading-relaxed">{authError}</span>
          <button
            type="button"
            onClick={clearAuthError}
            aria-label={t.closeLabel}
            className="shrink-0 rounded-full p-0.5 text-red-600 hover:bg-red-100 dark:text-red-400 dark:hover:bg-red-500/15 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {cityToast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-[#34313A] bg-[#161517] px-4 py-2 text-xs font-semibold text-[#f3cf1f] shadow-lg"
        >
          {cityToast}
        </div>
      )}

      <CitySwitchModal
        activeCity={activeCity}
        suggestedCity={suggestedCity}
        suggestedCityHas360={suggestedCityHas360}
        lang={lang}
        onAccept={handleAcceptSuggestedCity}
        onDismiss={handleDismissSuggestedCity}
      />

      <PWAInstallPromptModal lang={lang} canShow={!suggestedCity} />
      <PWAUpdateBanner lang={lang} isTabsView={route.screen === 'tabs'} />
      <MiniMusicPlayer
        lang={lang}
        screen={route.screen}
        activeTab={route.screen === 'tabs' ? route.tab : undefined}
        modalOpen={showAnalyticsModal || showAppQRModal || Boolean(suggestedCity)}
      />
      <OfflineIndicator lang={lang} />
      <Analytics />
    </MusicProvider>
  );
}

const CITY_SWITCH_DISMISSED_KEY = 'peru360_city_switch_dismissed';
const LARGE_TEXT_STORAGE_KEY = 'motupe360_large_text';
const THEME_STORAGE_KEY = 'peruen360_theme';

export function App() {
  const [lang, setLang] = useState<Language>(() => getInitialLanguage());
  const [largeText, setLargeText] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(LARGE_TEXT_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'auto') {
        return saved;
      }
      return 'auto';
    } catch {
      return 'auto';
    }
  });
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (!window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(media.matches);
    const onMediaChange = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches);
    };
    media.addEventListener('change', onMediaChange);
    return () => media.removeEventListener('change', onMediaChange);
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    theme === 'auto' ? (systemPrefersDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    document.documentElement.classList.toggle('motupe-large-text', largeText);
  }, [largeText]);

  useEffect(() => {
    const isDark = resolvedTheme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#161517' : '#F7F6F2');
    }
  }, [resolvedTheme]);

  const handleChangeTheme = useCallback((next: ThemeMode) => {
    setTheme(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode =
        prev === 'auto' ? 'light' : prev === 'light' ? 'dark' : 'auto';
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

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
        theme={theme}
        resolvedTheme={resolvedTheme}
        onToggleTheme={handleToggleTheme}
        onChangeTheme={handleChangeTheme}
      />
    </AuthProvider>
  );
}

export default App;
