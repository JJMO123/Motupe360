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
  RefreshCw,
  SlidersHorizontal,
  Type,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnalyticsModal } from './components/AnalyticsModal';
import { BottomTabBar, TabKey } from './components/BottomTabBar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PWAInstallPromptModal } from './components/PWAInstallPromptModal';
import { PWAUpdateBanner } from './components/PWAUpdateBanner';
import { QRCodeModal } from './components/QRCodeModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import {
  getCityById,
  getCitySubtitle,
  getSavedActiveCityId,
  PERU_CITIES,
  saveActiveCityId,
} from './data/cities';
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
import { GeoCoords, haversineKm } from './utils/customPlaces';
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
  const [activeCityId, setActiveCityId] = useState<string>(() => getSavedActiveCityId());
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
  const activeCity = useMemo(() => getCityById(activeCityId), [activeCityId]);
  const suggestedCity = useMemo(
    () => (suggestedCityId ? getCityById(suggestedCityId) : null),
    [suggestedCityId]
  );

  const showBriefCityToast = useCallback((msg: string) => {
    setCityToast(msg);
    window.setTimeout(() => {
      setCityToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const handleSelectCity = useCallback((nextCityId: string) => {
    setActiveCityId(nextCityId);
    saveActiveCityId(nextCityId);
    setShowCityMenu(false);
    setSuggestedCityId(null);
  }, []);

  const checkCoordsForCitySwitch = useCallback(
    (coords: GeoCoords, manual = false) => {
      const closestMatch = PERU_CITIES.map((city) => ({
        city,
        distKm: haversineKm(coords, city.center),
      }))
        .filter((entry) => entry.distKm <= entry.city.radiusKm)
        .sort((a, b) => a.distKm - b.distKm)[0];

      if (closestMatch && closestMatch.city.id !== activeCityId) {
        setSuggestedCityId(closestMatch.city.id);
        setShowCityMenu(false);
        return;
      }

      if (manual) {
        setShowCityMenu(false);
        showBriefCityToast(t.cityNoDetectedChange);
      }
    },
    [activeCityId, showBriefCityToast, t.cityNoDetectedChange]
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

  // Silent proximity check only if geolocation permission was already granted
  useEffect(() => {
    if (
      route.screen !== 'tabs' ||
      !('geolocation' in navigator) ||
      !('permissions' in navigator)
    ) {
      return;
    }
    let cancelled = false;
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
          { maximumAge: 180000, timeout: 8000 }
        );
      })
      .catch(() => {
        // ignore permissions API errors on unsupported browsers
      });
    return () => {
      cancelled = true;
    };
  }, [route.screen, checkCoordsForCitySwitch]);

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
    setShowCityMenu(false);
    window.location.hash = `/${tab}`;
    setRoute({ screen: 'tabs', tab });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigateToPlace = useCallback((placeId: string, returnTab: TabKey) => {
    setShowAccountMenu(false);
    setShowPrefsMenu(false);
    setShowCityMenu(false);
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
        <div className="min-h-[100dvh] bg-[#161517] text-[#F7F6F2] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
          <header className="sticky top-0 z-20 border-b border-[#2A2830] bg-[#161517]/95 pt-[env(safe-area-inset-top)] backdrop-blur-md shadow-[0_4px_20px_rgba(0,0,0,0.35)]">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3.5 py-2.5 sm:px-6">
              <div className="relative flex min-w-0 items-center gap-2 sm:gap-2.5">
                <button
                  type="button"
                  onClick={() => navigateToTab('explore')}
                  aria-label="Perú en 360°"
                  className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#34313A] bg-white p-0.5 sm:h-11 sm:w-11 cursor-pointer"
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
                    className="block text-left font-display text-[15px] leading-none font-bold tracking-tight whitespace-nowrap text-[#F7F6F2] sm:text-xl cursor-pointer"
                  >
                    Perú en <span className="text-[#f3cf1f]">360°</span>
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
                    className="mt-0.5 inline-flex items-center gap-1 rounded-md px-1 py-0.5 -ml-1 text-[11px] leading-tight font-semibold tracking-wide whitespace-nowrap text-[#C6C2CE] transition-colors hover:bg-[#1F1E22] hover:text-[#f3cf1f] cursor-pointer"
                  >
                    <MapPin size={11} className="shrink-0 text-[#f3cf1f]" />
                    <span>{activeCity.shortName}</span>
                    <span className="hidden sm:inline text-[#948F9E]">
                      · {getCitySubtitle(activeCity, lang)}
                    </span>
                    <ChevronDown
                      size={12}
                      className={`shrink-0 transition-transform ${showCityMenu ? 'rotate-180 text-[#f3cf1f]' : ''}`}
                    />
                  </button>
                </div>

                {showCityMenu && (
                  <div className="absolute top-12 left-0 z-30 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#34313A] bg-[#1F1E22] p-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.55)]">
                    <div className="flex items-center justify-between px-2 py-1">
                      <span className="text-[11px] font-bold tracking-wide text-[#948F9E] uppercase">
                        {t.citySelectorTitle}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowCityMenu(false)}
                        aria-label={t.closeLabel}
                        className="rounded-lg p-1 text-[#C6C2CE] hover:bg-[#28262C] cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </div>

                    <div className="mt-1 max-h-64 space-y-1 overflow-y-auto pr-0.5">
                      {PERU_CITIES.map((city) => {
                        const selected = city.id === activeCityId;
                        return (
                          <button
                            key={city.id}
                            type="button"
                            onClick={() => handleSelectCity(city.id)}
                            className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                              selected
                                ? 'border border-[#FF5412] bg-[#2A2426]'
                                : 'border border-transparent hover:bg-[#28262C]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-[#F7F6F2]">
                                  {city.name}
                                </span>
                                <span className="text-[10px] font-semibold text-[#948F9E]">
                                  · {city.department}
                                </span>
                              </div>
                              <p className="truncate text-[11px] text-[#C6C2CE]">
                                {city.tagline[lang]}
                              </p>
                            </div>
                            {selected && (
                              <Check size={14} className="shrink-0 text-[#f3cf1f]" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-2 border-t border-[#34313A] pt-2">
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
                  <div className="flex items-center rounded-xl border border-[#34313A] bg-[#1F1E22] p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => onChangeLang('es')}
                      className={`rounded-lg px-2.5 py-1 whitespace-nowrap transition-colors cursor-pointer ${
                        lang === 'es'
                          ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                          : 'text-[#C6C2CE] hover:text-[#F7F6F2]'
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
                          : 'text-[#C6C2CE] hover:text-[#F7F6F2]'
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
                        ? 'border-[#f3cf1f] bg-[#f3cf1f] text-[#161517]'
                        : 'border-[#34313A] bg-[#1F1E22] text-[#C6C2CE] hover:border-[#f3cf1f]/60 hover:text-[#F7F6F2]'
                    }`}
                  >
                    <Type size={15} className={largeText ? 'text-[#161517]' : 'text-[#f3cf1f]'} />
                  </button>
                </div>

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
                      ? 'border-[#f3cf1f] bg-[#f3cf1f] text-[#161517]'
                      : 'border-[#34313A] bg-[#1F1E22] text-[#F7F6F2] hover:border-[#f3cf1f]/60'
                  }`}
                >
                  <SlidersHorizontal
                    size={13}
                    className={showPrefsMenu || largeText ? 'text-[#161517]' : 'text-[#f3cf1f]'}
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
                      ? 'border-[#f3cf1f] bg-[#f3cf1f] text-[#161517]'
                      : 'border-[#34313A] bg-[#1F1E22] text-[#C6C2CE] hover:border-[#f3cf1f]/60 hover:text-[#F7F6F2]'
                  }`}
                >
                  <Bookmark size={15} className={route.tab === 'gallery' ? 'text-[#161517]' : ''} />
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowAnalyticsModal(true)}
                    className="hidden sm:flex h-9 items-center gap-1.5 rounded-xl border border-[#f3cf1f]/50 bg-[#1F1E22] px-3 text-xs font-semibold text-[#f3cf1f] whitespace-nowrap shrink-0 transition-colors hover:bg-[#f3cf1f] hover:text-[#161517] cursor-pointer"
                  >
                    <BarChart3 size={14} />
                    <span>{t.analyticsButton}</span>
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
                    className="flex h-9 items-center gap-1.5 rounded-xl border border-[#34313A] bg-[#1F1E22] px-2.5 text-xs font-semibold text-[#F7F6F2] whitespace-nowrap shrink-0 transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#28262C] sm:px-3 cursor-pointer"
                  >
                    <LogIn size={13} className="text-[#f3cf1f]" />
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
                    className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 border-[#f3cf1f] bg-[#1F1E22] cursor-pointer"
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
                  <div className="absolute top-11 right-0 z-30 w-60 rounded-2xl border border-[#34313A] bg-[#1F1E22] p-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)] sm:hidden">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#F7F6F2]">
                        {t.headerLanguageLabel}
                      </span>
                      <div className="flex items-center rounded-xl border border-[#34313A] bg-[#161517] p-0.5 text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => onChangeLang('es')}
                          className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                            lang === 'es'
                              ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                              : 'text-[#C6C2CE] hover:text-[#F7F6F2]'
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
                              : 'text-[#C6C2CE] hover:text-[#F7F6F2]'
                          }`}
                        >
                          EN
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#34313A] pt-2.5">
                      <span className="text-xs font-bold text-[#F7F6F2]">
                        {t.headerTextSizeLabel}
                      </span>
                      <button
                        type="button"
                        onClick={onToggleLargeText}
                        aria-pressed={largeText}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                          largeText
                            ? 'border-[#f3cf1f] bg-[#f3cf1f] text-[#161517]'
                            : 'border-[#34313A] bg-[#161517] text-[#F7F6F2] hover:border-[#f3cf1f]/60'
                        }`}
                      >
                        <Type size={13} className={largeText ? 'text-[#161517]' : 'text-[#f3cf1f]'} />
                        <span>{largeText ? t.textSizeLarge : t.textSizeNormal}</span>
                      </button>
                    </div>

                    <div className="mt-2.5 flex flex-col gap-2 border-t border-[#34313A] pt-2.5 empty:hidden">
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
                          <span>{t.analyticsButton}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {showAccountMenu && user && (
                  <div className="absolute top-11 right-0 z-30 w-64 rounded-2xl border border-[#34313A] bg-[#1F1E22] p-3 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
                    <p className="truncate text-xs font-bold text-[#F7F6F2]">
                      {user.displayName || user.email}
                    </p>
                    <p className="truncate text-[11px] text-[#948F9E]">
                      {user.email}
                    </p>

                    <div className="mt-2.5 space-y-1 border-t border-[#34313A] pt-2">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowAccountMenu(false);
                            setShowAnalyticsModal(true);
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#F7F6F2] hover:bg-[#28262C] cursor-pointer"
                        >
                          <BarChart3 size={14} className="text-[#f3cf1f]" />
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
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-[#F7F6F2] hover:bg-[#28262C] cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <RefreshCw
                            size={14}
                            className={checkingUpdate ? 'animate-spin text-[#f3cf1f]' : 'text-[#f3cf1f]'}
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
                        <span className="text-[10px] font-medium tabular-nums text-[#948F9E]">
                          v{appVersion}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAccountMenu(false);
                          void signOutUser();
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-red-400 hover:bg-red-500/15 cursor-pointer"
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

          {/* GPS City Proximity Suggestion Banner */}
          {suggestedCity && suggestedCity.id !== activeCityId && (
            <div className="border-b border-[#FF5412]/40 bg-[#1F1E22] px-3.5 py-2.5 sm:px-6">
              <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-[#F7F6F2]">
                  <LocateFixed size={15} className="shrink-0 text-[#f3cf1f]" />
                  <span>
                    {t.cityDetectPromptPrefix}{' '}
                    <strong className="font-bold text-[#f3cf1f]">
                      {suggestedCity.name} ({suggestedCity.department})
                    </strong>
                    .
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectCity(suggestedCity.id)}
                    className="rounded-lg bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-3 py-1.5 text-xs font-bold text-white transition-opacity hover:opacity-95 cursor-pointer"
                  >
                    {t.cityDetectPromptSwitch} {suggestedCity.shortName}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSuggestedCityId(null)}
                    className="rounded-lg border border-[#34313A] bg-[#28262C] px-2.5 py-1.5 text-xs font-semibold text-[#C6C2CE] hover:text-[#F7F6F2] cursor-pointer"
                  >
                    {t.cityDetectPromptDismiss}
                  </button>
                </div>
              </div>
            </div>
          )}

          {cityToast && (
            <div
              role="status"
              className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-[#34313A] bg-[#1F1E22] px-4 py-2 text-xs font-semibold text-[#f3cf1f] shadow-lg"
            >
              {cityToast}
            </div>
          )}

          {route.tab === 'explore' && (
            <ExploreScreen
              onSelectPlace={(place) => navigateToPlace(place.id, 'explore')}
              lang={lang}
              activeCityId={activeCityId}
              onSelectCity={handleSelectCity}
              onDetectedLocation={(coords) => checkCoordsForCitySwitch(coords, false)}
            />
          )}
          {route.tab === 'map' && (
            <MapScreen
              onSelectPlace={(place) => navigateToPlace(place.id, 'map')}
              lang={lang}
              activeCityId={activeCityId}
              onDetectedLocation={(coords) => checkCoordsForCitySwitch(coords, false)}
            />
          )}
          {route.tab === 'community' && (
            <CommunityScreen
              lang={lang}
              activeCityId={activeCityId}
              highlightedPhotoId={route.sharedPhotoId}
            />
          )}
          {route.tab === 'businesses' && (
            <BusinessesScreen lang={lang} activeCityId={activeCityId} />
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
          <BottomTabBar
            activeTab={route.tab}
            onSelectTab={navigateToTab}
            lang={lang}
            cityLabel={activeCity.shortName}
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
        activeCityId={activeCityId}
      />

      {authError && route.screen !== 'photo360' && (
        <div
          role="alert"
          className="fixed bottom-20 left-1/2 z-50 flex w-[92%] max-w-md -translate-x-1/2 items-start gap-2.5 rounded-xl border border-red-500/40 bg-[#1F1E22] p-3 text-xs font-medium text-red-300 shadow-2xl"
        >
          <span className="flex-1 leading-relaxed">{authError}</span>
          <button
            type="button"
            onClick={clearAuthError}
            aria-label={t.closeLabel}
            className="shrink-0 rounded-full p-0.5 text-red-400 hover:bg-red-500/15 cursor-pointer"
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
