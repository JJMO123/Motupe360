import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  LocateFixed,
  MapPin,
  MessageCircle,
  MessageSquare,
  Navigation,
  RefreshCw,
  Route,
  Search,
  Star,
  Store,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { BusinessDetailModal } from '../components/BusinessDetailModal';
import { ResilientImage } from '../components/ResilientImage';
import { VisitorPassport } from '../components/VisitorPassport';
import { useAuth } from '../context/AuthContext';
import { getCityById, getNextUpcomingCityEvent, useAllCities } from '../data/cities';
import {
  getCoordinates,
  getPlaceText,
  Place,
  PlaceCategory,
  SuggestedRoute,
  suggestedRoutes,
} from '../data/places';
import { db } from '../firebase';
import { uiText } from '../i18n/translations';
import type { BusinessCategory, BusinessRecord, GeoCoords, Language, PlaceEngagementSummary } from '../types/app';
import { trackVisit } from '../utils/analytics';
import { getPlanTierRank, mapBusinessDoc, parseBusinessPlanTier } from '../utils/businesses';
import { fetchPlaceEngagementSummaries } from '../utils/cloudSync';
import {
  formatDistanceCompact,
  hasCity360Views,
  haversineKm,
  useAllPlaces,
} from '../utils/customPlaces';
import { loadBusinessesCache, saveBusinessesCache } from '../utils/offlineCache';
import { getVisitedPlaceIds, STORAGE_UPDATED_EVENT } from '../utils/storage';

type ExploreScreenProps = {
  onSelectPlace: (place: Place) => void;
  lang: Language;
  activeCityId: string;
  onSelectCity: (cityId: string) => void;
  onDetectedLocation?: (coords: GeoCoords) => void;
  onOpenAbout?: () => void;
};

type CategoryFilter = 'all' | 'viewpoints' | PlaceCategory | 'businesses';

const VIEWPOINT_KEYWORDS =
  /(mirador|viewpoint|overlook|cerro|chalp[oó]n|chulp[oó]n|la vieja|rajado|purgatorio|yanahuara|malec[oó]n)/i;

function isViewpointPlace(place: Place): boolean {
  return (
    VIEWPOINT_KEYWORDS.test(place.name) ||
    VIEWPOINT_KEYWORDS.test(place.nameEn) ||
    VIEWPOINT_KEYWORDS.test(place.description) ||
    VIEWPOINT_KEYWORDS.test(place.id)
  );
}

export const ExploreScreen: React.FC<ExploreScreenProps> = ({
  onSelectPlace,
  lang,
  activeCityId,
  onSelectCity,
  onDetectedLocation,
  onOpenAbout,
}) => {
  const { user } = useAuth();
  const { allPlaces } = useAllPlaces();
  const allCities = useAllCities();
  const [cityScope, setCityScope] = useState<string>(activeCityId);
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [visitedIds, setVisitedIds] = useState<string[]>(() => getVisitedPlaceIds());
  const [summaries, setSummaries] = useState<Record<string, PlaceEngagementSummary>>({});
  const [businesses, setBusinesses] = useState<BusinessRecord[]>([]);
  const [loadingBusinesses, setLoadingBusinesses] = useState(true);
  const [bizLoadError, setBizLoadError] = useState(false);
  const [bizRetryTick, setBizRetryTick] = useState(0);
  const [selectedBusinessDetail, setSelectedBusinessDetail] = useState<BusinessRecord | null>(null);
  const [userLocation, setUserLocation] = useState<GeoCoords | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [showPassportModal, setShowPassportModal] = useState(false);
  const [dismissedFestivityId, setDismissedFestivityId] = useState<string | null>(null);
  const t = uiText[lang];

  const scopedCity = useMemo(
    () =>
      allCities.find((c) => c.id === (cityScope === 'all' ? activeCityId : cityScope)) ??
      getCityById(cityScope === 'all' ? activeCityId : cityScope),
    [allCities, cityScope, activeCityId]
  );

  useEffect(() => {
    setCityScope(activeCityId);
    setSelectedRouteId(null);
  }, [activeCityId]);

  useEffect(() => {
    if (cityScope !== 'motupe' && selectedCategory === 'businesses') {
      setSelectedCategory('all');
    }
  }, [cityScope, selectedCategory]);

  useEffect(() => {
    const onStorageUpdated = () => {
      setVisitedIds(getVisitedPlaceIds());
    };
    window.addEventListener(STORAGE_UPDATED_EVENT, onStorageUpdated);
    return () => window.removeEventListener(STORAGE_UPDATED_EVENT, onStorageUpdated);
  }, []);

  const allPlacesIdsKey = useMemo(() => allPlaces.map((p) => p.id).join(','), [allPlaces]);

  useEffect(() => {
    let active = true;
    const ids = allPlacesIdsKey ? allPlacesIdsKey.split(',') : [];
    void fetchPlaceEngagementSummaries(ids)
      .then((data) => {
        if (active) setSummaries(data);
      })
      .catch(() => {
        // Keep silent if offline
      });
    return () => {
      active = false;
    };
  }, [bizRetryTick, allPlacesIdsKey]);

  useEffect(() => {
    let active = true;
    setLoadingBusinesses(true);
    setBizLoadError(false);

    void loadBusinessesCache().then((cached) => {
      if (active && cached.length > 0) {
        const now = Date.now();
        const valid = cached
          .filter((item) => item.membershipExpiresAtMs > now)
          .map((item) => ({
            ...item,
            planTier: parseBusinessPlanTier(item.planTier),
            is360: typeof item.is360 === 'boolean' ? item.is360 : item.planTier !== 'standard',
          }));
        setBusinesses((prev) => (prev.length > 0 ? prev : valid));
        setLoadingBusinesses(false);
      }
    });

    const q = query(collection(db, 'businesses'), where('status', '==', 'active'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const items = snap.docs
          .map((d) => mapBusinessDoc({ id: d.id, data: () => d.data() }))
          .filter((item) => item.membershipExpiresAtMs > now)
          .sort((a, b) => {
            const rankDiff = getPlanTierRank(a.planTier) - getPlanTierRank(b.planTier);
            if (rankDiff !== 0) return rankDiff;
            return a.name.localeCompare(b.name);
          });
        setBusinesses(items);
        setLoadingBusinesses(false);
        setBizLoadError(false);
        void saveBusinessesCache(items);
      },
      () => {
        setLoadingBusinesses(false);
        setBizLoadError(true);
      }
    );

    return () => {
      active = false;
      unsub();
    };
  }, [bizRetryTick]);

  const categories: { key: CategoryFilter; label: string }[] = [
    { key: 'all', label: t.allCategories },
    { key: 'viewpoints', label: t.catViewpoints },
    { key: 'culture', label: t.catHistory },
    { key: 'nature', label: t.catNature },
    { key: 'religious', label: t.catReligious },
    ...(cityScope === 'motupe' ? [{ key: 'businesses' as const, label: t.catBusinesses }] : []),
  ];

  const categoryLabelMap: Record<PlaceCategory, string> = {
    culture: t.catHistory,
    nature: t.catNature,
    religious: t.catReligious,
  };

  const bizCategoryLabels = useMemo<Record<BusinessCategory, string>>(
    () => ({
      restaurant: t.businessesCatRestaurant,
      lodging: t.businessesCatLodging,
      crafts: t.businessesCatCrafts,
      tours: t.businessesCatTours,
      services: t.businessesCatServices,
    }),
    [t]
  );

  const cityNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of allCities) {
      map.set(c.id, c.shortName);
    }
    return map;
  }, [allCities]);

  const scopedPlaces = useMemo(() => {
    if (cityScope === 'all') return allPlaces;
    return allPlaces.filter((p) => (p.cityId || 'motupe') === cityScope);
  }, [allPlaces, cityScope]);

  const scopedBusinesses = useMemo(() => {
    if (cityScope === 'all') return businesses;
    return businesses.filter((b) => (b.cityId || 'motupe') === cityScope);
  }, [businesses, cityScope]);

  const cityRoutes = useMemo<SuggestedRoute[]>(() => {
    if (cityScope === 'motupe') return suggestedRoutes;
    if (cityScope === 'all' || scopedPlaces.length < 2) return [];

    const formatDuration = (count: number) => {
      const totalMins = count * 35;
      if (totalMins < 60) {
        return { es: `~${totalMins} min`, en: `~${totalMins} min` };
      }
      const hours = Math.round((totalMins / 60) * 10) / 10;
      return { es: `~${hours} h`, en: `~${hours} h` };
    };

    const routes: SuggestedRoute[] = [
      {
        id: `full-${cityScope}`,
        title: {
          es: uiText.es.dynamicRouteFullPrefix.replace('{city}', scopedCity.shortName),
          en: uiText.en.dynamicRouteFullPrefix.replace('{city}', scopedCity.shortName),
        },
        duration: formatDuration(scopedPlaces.length),
        placeIds: scopedPlaces.map((p) => p.id),
      },
    ];

    const cultureIds = scopedPlaces
      .filter((p) => p.category === 'culture' || p.category === 'religious')
      .map((p) => p.id);
    if (cultureIds.length >= 2 && cultureIds.length < scopedPlaces.length) {
      routes.push({
        id: `culture-${cityScope}`,
        title: { es: uiText.es.dynamicRouteCulture, en: uiText.en.dynamicRouteCulture },
        duration: formatDuration(cultureIds.length),
        placeIds: cultureIds,
      });
    }

    const natureIds = scopedPlaces
      .filter((p) => p.category === 'nature' || isViewpointPlace(p))
      .map((p) => p.id);
    if (natureIds.length >= 2 && natureIds.length < scopedPlaces.length) {
      routes.push({
        id: `nature-${cityScope}`,
        title: { es: uiText.es.dynamicRouteNature, en: uiText.en.dynamicRouteNature },
        duration: formatDuration(natureIds.length),
        placeIds: natureIds,
      });
    }

    return routes;
  }, [cityScope, scopedPlaces, scopedCity.shortName]);

  const activeRoute = useMemo(
    () => cityRoutes.find((r) => r.id === selectedRouteId) ?? null,
    [cityRoutes, selectedRouteId]
  );

  const upcomingFestivity = useMemo(() => {
    if (cityScope === 'all') return null;
    const next = getNextUpcomingCityEvent(scopedCity.events);
    if (!next || next.daysUntil > 14) return null;
    return next;
  }, [cityScope, scopedCity.events]);

  const handleSelectCityChip = (nextScope: string) => {
    setCityScope(nextScope);
    setSelectedRouteId(null);
    if (nextScope !== 'all') {
      onSelectCity(nextScope);
    }
  };

  const handleToggleNearMe = () => {
    if (userLocation) {
      setUserLocation(null);
      setGeoError(null);
      return;
    }
    setGeoError(null);
    if (!('geolocation' in navigator)) {
      setGeoError(t.nearMeErrorUnavailable);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextCoords = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setUserLocation(nextCoords);
        setLocating(false);
        onDetectedLocation?.(nextCoords);
      },
      () => {
        setLocating(false);
        setGeoError(t.nearMeErrorDenied);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const filteredPlaces = useMemo(() => {
    if (selectedCategory === 'businesses') return [];
    const queryStr = searchQuery.trim().toLowerCase();

    let baseList = scopedPlaces;
    if (activeRoute) {
      baseList = activeRoute.placeIds
        .map((id) => scopedPlaces.find((p) => p.id === id))
        .filter((p): p is Place => Boolean(p));
    }

    const filtered = baseList.filter((place) => {
      const matchesCategory =
        activeRoute !== null ||
        selectedCategory === 'all' ||
        (selectedCategory === 'viewpoints'
          ? isViewpointPlace(place)
          : place.category === selectedCategory);
      if (!matchesCategory) return false;
      if (!queryStr) return true;
      const localized = getPlaceText(place, lang);
      const cityLabel = (cityNameById.get(place.cityId || 'motupe') || '').toLowerCase();
      return (
        localized.name.toLowerCase().includes(queryStr) ||
        localized.description.toLowerCase().includes(queryStr) ||
        cityLabel.includes(queryStr)
      );
    });

    if (userLocation && !activeRoute) {
      return [...filtered].sort((a, b) => {
        const ca = getCoordinates(a.link);
        const cb = getCoordinates(b.link);
        const da = ca ? haversineKm(userLocation, ca) : Number.MAX_SAFE_INTEGER;
        const db = cb ? haversineKm(userLocation, cb) : Number.MAX_SAFE_INTEGER;
        return da - db;
      });
    }

    return filtered;
  }, [scopedPlaces, selectedCategory, activeRoute, searchQuery, lang, userLocation, cityNameById]);

  const filteredBusinesses = useMemo(() => {
    if (selectedCategory !== 'businesses') return [];
    const queryStr = searchQuery.trim().toLowerCase();

    const filtered = scopedBusinesses.filter((biz) => {
      if (!queryStr) return true;
      const cityLabel = (cityNameById.get(biz.cityId || 'motupe') || '').toLowerCase();
      return (
        biz.name.toLowerCase().includes(queryStr) ||
        biz.description.toLowerCase().includes(queryStr) ||
        biz.address.toLowerCase().includes(queryStr) ||
        bizCategoryLabels[biz.category].toLowerCase().includes(queryStr) ||
        cityLabel.includes(queryStr)
      );
    });

    if (userLocation) {
      return [...filtered].sort((a, b) => {
        const da = haversineKm(userLocation, { latitude: a.latitude, longitude: a.longitude });
        const db = haversineKm(userLocation, { latitude: b.latitude, longitude: b.longitude });
        return da - db;
      });
    }
    return filtered;
  }, [scopedBusinesses, selectedCategory, searchQuery, userLocation, cityNameById, bizCategoryLabels]);

  const handleOpenBusinessViewer = (biz: BusinessRecord) => {
    void trackVisit({
      screen: 'businesses',
      placeId: `biz_view_${biz.id}`,
      lang,
      user,
    });
    setSelectedBusinessDetail(biz);
  };

  const resetAllFilters = () => {
    setSelectedCategory('all');
    setSelectedRouteId(null);
    setSearchQuery('');
  };

  return (
    <div className="min-h-screen bg-[#F7F6F2] px-4 pt-5 pb-24 text-[#161517] dark:bg-[#161517] dark:text-[#F7F6F2] sm:px-6">
      <div className="mx-auto max-w-5xl">
        {/* Top Row: Visitor Passport Progress + Search */}
        <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-12 md:items-start">
          <div className="md:col-span-6">
            <VisitorPassport
              allPlaces={allPlaces}
              visitedIds={visitedIds}
              lang={lang}
              variant="compact"
              onOpenFull={() => setShowPassportModal(true)}
            />
          </div>

          <div className="relative md:col-span-6">
            <Search
              size={18}
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#6F6A7A] dark:text-[#948F9E]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                cityScope === 'all'
                  ? t.exploreSearchAllPlaceholder
                  : lang === 'en'
                    ? `Search 360° places in ${scopedCity.shortName}...`
                    : `Buscar lugares o miradores en ${scopedCity.shortName}...`
              }
              className="w-full rounded-2xl border border-[#E2DFE7] bg-white py-3.5 pr-10 pl-11 text-sm text-[#161517] shadow-[0_6px_20px_rgba(22,21,23,0.06)] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:shadow-[0_10px_28px_rgba(0,0,0,0.32)] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-[#6F6A7A] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C] cursor-pointer"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Fast City / Region Filter Strip */}
        <div className="no-scrollbar mb-3 flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => handleSelectCityChip('all')}
            className={`min-h-[38px] shrink-0 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              cityScope === 'all'
                ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white shadow-[0_6px_16px_rgba(244,43,110,0.25)]'
                : 'border border-[#E2DFE7] bg-white text-[#4A4752] hover:border-[#FF5412]/50 hover:text-[#161517] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2]'
            }`}
          >
            {t.cityFilterAll}
          </button>

          {allCities.map((city) => {
            const active = cityScope === city.id;
            const cityReady = hasCity360Views(allPlaces, city.id);
            return (
              <button
                key={city.id}
                type="button"
                onClick={() => handleSelectCityChip(city.id)}
                className={`flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white shadow-[0_6px_16px_rgba(244,43,110,0.25)]'
                    : 'border border-[#E2DFE7] bg-white text-[#4A4752] hover:border-[#FF5412]/50 hover:text-[#161517] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2]'
                }`}
              >
                <MapPin
                  size={12}
                  className={active ? 'text-white' : 'text-[#FF5412] dark:text-[#f3cf1f]'}
                />
                <span>{city.shortName}</span>
                {!cityReady && (
                  <span
                    className={`text-[10px] font-medium ${
                      active ? 'text-white/85' : 'text-[#6F6A7A] dark:text-[#948F9E]'
                    }`}
                  >
                    · {t.cityStatusSoonLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Upcoming Local Festivity Notice (<= 14 days away) */}
        {upcomingFestivity && dismissedFestivityId !== upcomingFestivity.id && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5BD0F] bg-[#FFF7DF] px-3.5 py-2.5 text-xs dark:border-[#f3cf1f]/40 dark:bg-[#1F1E22]">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <Calendar size={16} className="shrink-0 text-[#9E7B00] dark:text-[#f3cf1f]" />
              <p className="min-w-0 truncate text-[#161517] dark:text-[#F7F6F2]">
                <span className="font-bold text-[#9E7B00] dark:text-[#f3cf1f]">
                  {upcomingFestivity.daysUntil === 0
                    ? t.calendarToday
                    : upcomingFestivity.daysUntil === 1
                      ? t.calendarTomorrow
                      : `${t.calendarDaysLeftPrefix} ${upcomingFestivity.daysUntil} ${t.calendarDaysLeftSuffix}`}
                </span>
                <span aria-hidden="true" className="mx-1.5 text-[#6F6A7A] dark:text-[#948F9E]">
                  ·
                </span>
                <span className="font-semibold">{upcomingFestivity.title[lang]}</span>
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {onOpenAbout && (
                <button
                  type="button"
                  onClick={onOpenAbout}
                  className="min-h-[34px] rounded-xl bg-[#f3cf1f] px-3 text-[11px] font-bold text-[#161517] transition-colors hover:bg-[#DFBC12] cursor-pointer"
                >
                  {t.viewCalendarLink}
                </button>
              )}
              <button
                type="button"
                onClick={() => setDismissedFestivityId(upcomingFestivity.id)}
                aria-label={t.closeLabel}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#4A4752] hover:bg-[#161517]/10 dark:text-[#C6C2CE] dark:hover:bg-white/10 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Suggested 1-Day Routes */}
        {cityRoutes.length > 0 && scopedPlaces.length > 0 && selectedCategory !== 'businesses' && (
          <div className="mb-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#161517] dark:text-[#F7F6F2] uppercase">
                <Route size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                {t.suggestedRoutes}
              </span>
              {activeRoute && (
                <button
                  type="button"
                  onClick={() => setSelectedRouteId(null)}
                  className="text-xs font-bold text-[#D92D4C] dark:text-[#f3cf1f] hover:underline cursor-pointer"
                >
                  {t.clearRoute}
                </button>
              )}
            </div>
            <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
              {cityRoutes.map((route) => {
                const isSelected = selectedRouteId === route.id;
                return (
                  <button
                    key={route.id}
                    type="button"
                    onClick={() => setSelectedRouteId(isSelected ? null : route.id)}
                    className={`flex shrink-0 flex-col items-start rounded-xl px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#f3cf1f] text-[#161517] shadow-[0_8px_20px_rgba(243,207,31,0.28)]'
                        : 'border border-[#E2DFE7] bg-white text-[#161517] hover:border-[#FF5412]/50 hover:bg-[#EFECE6] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#28262C]'
                    }`}
                  >
                    <span className="text-xs font-semibold whitespace-nowrap">
                      {route.title[lang]}
                    </span>
                    <span
                      className={`mt-0.5 flex items-center gap-1 text-[11px] tabular-nums ${
                        isSelected
                          ? 'text-[#161517]/80 font-semibold'
                          : 'text-[#6F6A7A] dark:text-[#C6C2CE]'
                      }`}
                    >
                      <Clock size={11} />
                      {route.duration[lang]} · {route.placeIds.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Category Filter + Near Me GPS Strip */}
        {!activeRoute && (
          <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={handleToggleNearMe}
              disabled={locating}
              className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                userLocation
                  ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white shadow-[0_6px_18px_rgba(244,43,110,0.3)] hover:brightness-110'
                  : 'border border-[#E2DFE7] bg-white text-[#161517] hover:border-[#FF5412]/50 hover:bg-[#EFECE6] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#28262C]'
              }`}
            >
              <LocateFixed
                size={14}
                className={
                  locating
                    ? 'animate-spin text-[#FF5412] dark:text-[#f3cf1f]'
                    : userLocation
                      ? 'text-white'
                      : 'text-[#FF5412] dark:text-[#f3cf1f]'
                }
              />
              <span>
                {locating
                  ? t.nearMeLocating
                  : userLocation
                    ? t.nearMeReset
                    : t.nearMeButton}
              </span>
            </button>

            {categories.map((cat) => {
              const active = selectedCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setSelectedCategory(cat.key)}
                  className={`min-h-[40px] shrink-0 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#f3cf1f] font-bold text-[#161517]'
                      : 'border border-[#E2DFE7] bg-white text-[#4A4752] hover:border-[#FF5412]/50 hover:text-[#161517] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        )}

        {geoError && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-[#FF5412]/40 bg-[#FFEBE8] px-3.5 py-2 text-xs font-medium text-[#B32812] dark:bg-[#FF5412]/10 dark:text-[#FFD0BE]">
            <span>{geoError}</span>
            <button
              type="button"
              onClick={() => setGeoError(null)}
              className="ml-2 rounded-full p-0.5 text-[#B32812] transition-colors hover:bg-[#FF5412]/15 dark:text-[#FFD0BE] dark:hover:bg-[#FF5412]/20 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {userLocation && !activeRoute && (scopedPlaces.length > 0 || filteredBusinesses.length > 0) && (
          <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
            <MapPin size={13} className="text-[#FF5412] dark:text-[#f3cf1f]" />
            <span>{t.nearMeSortedHint}</span>
          </p>
        )}

        {/* Businesses Category Inline View */}
        {selectedCategory === 'businesses' ? (
          loadingBusinesses && businesses.length === 0 ? (
            <div className="rounded-2xl border border-[#E2DFE7] bg-white p-10 text-center text-sm text-[#4A4752] shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE]">
              {t.loading360}
            </div>
          ) : bizLoadError && businesses.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#E2DFE7] bg-white p-8 text-center shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22]">
              <WifiOff size={32} className="text-[#FF5412] dark:text-[#f3cf1f]" />
              <div>
                <p className="font-display text-base font-bold text-[#161517] dark:text-[#F7F6F2]">
                  {t.dataLoadError}
                </p>
                <p className="mt-1 text-xs text-[#4A4752] dark:text-[#C6C2CE]">
                  {t.offlineRetryHint}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBizRetryTick((n) => n + 1)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-xs font-bold text-white transition-all hover:brightness-110 cursor-pointer"
              >
                <RefreshCw size={14} />
                <span>{t.retryLabel}</span>
              </button>
            </div>
          ) : filteredBusinesses.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#E2DFE7] bg-white p-10 text-center text-sm text-[#4A4752] shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE]">
              <Store size={28} className="text-[#FF5412] dark:text-[#f3cf1f]" />
              <p>{t.businessesEmpty}</p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="rounded-xl bg-[#f3cf1f] px-4 py-2 text-xs font-bold text-[#161517] hover:bg-[#DFBC12] cursor-pointer"
              >
                {t.resetFiltersBtn}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredBusinesses.map((biz) => {
                const cleanWa = biz.whatsapp.replace(/[^0-9]/g, '');
                const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${biz.latitude},${biz.longitude}`;
                const has360 = biz.is360 !== false;
                const cityLabel = cityNameById.get(biz.cityId || 'motupe') || 'Motupe';
                const distanceKm = userLocation
                  ? haversineKm(userLocation, {
                      latitude: biz.latitude,
                      longitude: biz.longitude,
                    })
                  : null;

                return (
                  <article
                    key={biz.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-[#E2DFE7] bg-white shadow-[0_6px_20px_rgba(22,21,23,0.06)] transition-all hover:border-[#FF5412]/60 dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)] dark:hover:border-[#f3cf1f]/60"
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenBusinessViewer(biz)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleOpenBusinessViewer(biz);
                        }
                      }}
                      className="relative h-48 w-full overflow-hidden bg-[#161517] cursor-pointer"
                    >
                      <ResilientImage
                        src={biz.imageDataUrl}
                        alt={biz.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        retryLabel={t.retryLabel}
                        errorLabel={t.imageLoadError}
                        insideInteractive
                      />
                      {has360 && (
                        <span className="pointer-events-none absolute top-3 right-3 z-10 rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
                          360°
                        </span>
                      )}
                      {cityScope === 'all' && (
                        <span className="pointer-events-none absolute top-3 left-3 z-10 rounded-full border border-white/15 bg-[#161517]/80 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-md">
                          {cityLabel}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold tracking-wide text-[#D92D4C] dark:text-[#f3cf1f]">
                            {bizCategoryLabels[biz.category]}
                          </span>
                          {distanceKm !== null && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold tabular-nums text-[#161517] dark:text-[#F7F6F2]">
                              <MapPin size={11} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                              {formatDistanceCompact(distanceKm, lang)}
                            </span>
                          )}
                        </div>
                        <h2
                          onClick={() => handleOpenBusinessViewer(biz)}
                          className="font-display mt-1 text-lg font-bold leading-snug text-[#161517] hover:text-[#FF5412] dark:text-[#F7F6F2] dark:hover:text-[#f3cf1f] cursor-pointer"
                        >
                          {biz.name}
                        </h2>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                          {biz.description}
                        </p>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2 border-t border-[#ECE8F0] pt-3 dark:border-[#2A2830]">
                        <button
                          type="button"
                          onClick={() => handleOpenBusinessViewer(biz)}
                          className="flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] px-2.5 text-xs font-bold text-[#161517] hover:border-[#FF5412]/50 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                        >
                          <Compass size={13} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                          <span>{t.businessViewDetailsLabel}</span>
                        </button>
                        {cleanWa && (
                          <a
                            href={`https://wa.me/${cleanWa}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              void trackVisit({
                                screen: 'businesses',
                                placeId: `biz_wa_${biz.id}`,
                                lang,
                                user,
                              });
                            }}
                            className="flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-2.5 text-xs font-bold text-white hover:brightness-110"
                          >
                            <MessageCircle size={13} />
                            <span>WhatsApp</span>
                          </a>
                        )}
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-2.5 text-xs font-bold text-[#161517] hover:border-[#FF5412]/50 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                        >
                          <Navigation size={13} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                          <span>GPS</span>
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : cityScope !== 'all' && scopedPlaces.length === 0 ? (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-2xl border border-[#E2DFE7] bg-white shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_12px_32px_rgba(0,0,0,0.4)]">
              <div className="relative h-44 w-full sm:h-52">
                <ResilientImage
                  src={scopedCity.heroImage}
                  alt={`${scopedCity.name}, ${scopedCity.department}`}
                  className="h-full w-full object-cover"
                  retryLabel={t.retryLabel}
                  errorLabel={t.imageLoadError}
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#161517]/90 via-[#161517]/30 to-transparent" />
                <div className="pointer-events-none absolute right-4 bottom-3 left-4 flex items-end justify-between gap-2 text-white">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f3cf1f]/40 bg-[#161517]/80 px-2.5 py-0.5 text-[11px] font-bold text-[#f3cf1f] backdrop-blur-md">
                      <Compass size={12} />
                      {scopedCity.name} · {scopedCity.department}
                    </span>
                    <p className="font-display mt-1 text-base font-bold sm:text-lg">
                      {scopedCity.tagline[lang]}
                    </p>
                  </div>
                  {scopedCity.heroCredit && (
                    <span className="rounded-md bg-[#161517]/70 px-2 py-0.5 text-[10px] font-medium text-white/85 backdrop-blur-xs">
                      {scopedCity.heroCredit}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
                <div className="max-w-xl">
                  <h2 className="font-display text-lg font-bold text-[#161517] dark:text-[#F7F6F2] sm:text-xl">
                    {t.cityEmptyExploreTitle}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE] sm:text-sm">
                    {t.cityEmptyExploreDesc}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleSelectCityChip('motupe')}
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-xs font-bold text-white shadow-[0_6px_18px_rgba(244,43,110,0.3)] transition-all hover:brightness-110 cursor-pointer"
                >
                  <Compass size={14} />
                  <span>{t.cityJumpToMotupe}</span>
                </button>
              </div>
            </div>

            {scopedCity.previewSpots.length > 0 && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {scopedCity.previewSpots
                  .filter((spot) => {
                    const q = searchQuery.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      spot.name[lang].toLowerCase().includes(q) ||
                      spot.summary[lang].toLowerCase().includes(q)
                    );
                  })
                  .map((spot) => (
                    <div
                      key={spot.id}
                      className="flex flex-col justify-between rounded-2xl border border-[#E2DFE7] bg-white p-4 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold tracking-wide text-[#D92D4C] dark:text-[#f3cf1f]">
                            {spot.category[lang]}
                          </span>
                          <span className="rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-2 py-0.5 text-[10px] font-bold text-[#4A4752] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE]">
                            {t.cityPreviewBadge}
                          </span>
                        </div>
                        <h3 className="font-display mt-1.5 text-base font-bold text-[#161517] dark:text-[#F7F6F2]">
                          {spot.name[lang]}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                          {spot.summary[lang]}
                        </p>
                      </div>

                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${spot.latitude},${spot.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-4 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-3 text-xs font-bold text-[#161517] transition-colors hover:border-[#FF5412]/50 hover:text-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#f3cf1f]"
                      >
                        <Navigation size={13} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                        <span>{t.directions}</span>
                      </a>
                    </div>
                  ))}
              </div>
            )}
          </div>
        ) : filteredPlaces.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#E2DFE7] bg-white p-10 text-center text-sm text-[#4A4752] shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
            <p>{t.noSearchResults}</p>
            {(selectedCategory !== 'all' || searchQuery) && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="rounded-xl bg-[#f3cf1f] px-4 py-2 text-xs font-bold text-[#161517] hover:bg-[#DFBC12] cursor-pointer"
              >
                {t.resetFiltersBtn}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredPlaces.map((item, idx) => {
              const localized = getPlaceText(item, lang);
              const isVisited = visitedIds.includes(item.id);
              const summary = summaries[item.id];
              const coords = getCoordinates(item.link);
              const distanceKm =
                userLocation && coords ? haversineKm(userLocation, coords) : null;
              const externalAuthor =
                item.author &&
                item.author !== 'Junior Mattos' &&
                item.author !== 'Perú en 360°'
                  ? item.author
                  : null;
              const itemCityLabel = cityNameById.get(item.cityId || 'motupe') || 'Motupe';

              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectPlace(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectPlace(item);
                    }
                  }}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#E2DFE7] bg-white text-left shadow-[0_6px_20px_rgba(22,21,23,0.06)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#FF5412]/60 hover:shadow-[0_12px_28px_rgba(22,21,23,0.12)] active:scale-[0.99] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)] dark:hover:border-[#f3cf1f]/70 dark:hover:shadow-[0_14px_34px_rgba(0,0,0,0.48)] cursor-pointer"
                >
                  {activeRoute ? (
                    <span className="pointer-events-none absolute top-3 left-3 z-10 rounded-lg border border-white/15 bg-[#161517]/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
                      {t.routeStep} {idx + 1}
                    </span>
                  ) : cityScope === 'all' ? (
                    <span className="pointer-events-none absolute top-3 left-3 z-10 rounded-full border border-white/15 bg-[#161517]/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
                      {itemCityLabel}
                    </span>
                  ) : null}

                  {isVisited ? (
                    <span className="pointer-events-none absolute top-3 right-3 z-10 flex items-center gap-1 rounded-full border border-white/15 bg-[#161517]/85 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
                      <CheckCircle2 size={12} className="text-[#f3cf1f]" />
                      {t.visitedBadge}
                    </span>
                  ) : (
                    <span className="pointer-events-none absolute top-3 right-3 z-10 rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm">
                      360°
                    </span>
                  )}

                  <div className="relative h-52 w-full overflow-hidden bg-[#161517]">
                    <ResilientImage
                      src={item.thumbnail}
                      alt={localized.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      retryLabel={t.retryLabel}
                      errorLabel={t.imageLoadError}
                      insideInteractive
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#161517]/70 to-transparent"
                    />
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold tracking-wide text-[#D92D4C] dark:text-[#f3cf1f]">
                          {isViewpointPlace(item) && selectedCategory === 'viewpoints'
                            ? t.catViewpoints
                            : categoryLabelMap[item.category]}
                        </span>
                        {isVisited && (
                          <span className="rounded-full border border-[#F42B6E]/35 bg-[#FFF0F5] px-2 py-0.5 text-[10px] font-bold text-[#D92D4C] dark:border-[#FF5412]/40 dark:bg-[#FF5412]/15 dark:text-[#FF7A4D]">
                            360°
                          </span>
                        )}
                      </div>

                      <h2 className="font-display mt-1 text-lg font-bold leading-snug text-[#161517] dark:text-[#F7F6F2]">
                        {localized.name}
                      </h2>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE] sm:text-sm">
                        {localized.description}
                      </p>
                      {externalAuthor && (
                        <p className="mt-2 truncate text-[11px] font-semibold text-[#6F6A7A] dark:text-[#948F9E]">
                          {lang === 'en' ? '360° by' : '360° por'}{' '}
                          <span className="text-[#161517] dark:text-[#F7F6F2]">{externalAuthor}</span>
                        </p>
                      )}
                    </div>

                    {(distanceKm !== null ||
                      (summary && (summary.ratingCount > 0 || summary.commentCount > 0))) && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#ECE8F0] pt-2.5 text-xs font-semibold tabular-nums text-[#4A4752] dark:border-[#2A2830] dark:text-[#C6C2CE]">
                        <div className="flex items-center gap-3">
                          {summary && summary.ratingCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-[#161517] dark:text-[#F7F6F2]">
                              <Star
                                size={12}
                                className="text-[#C69300] fill-[#f3cf1f] dark:text-[#f3cf1f]"
                              />
                              {summary.averageRating.toFixed(1)} ({summary.ratingCount})
                            </span>
                          )}
                          {summary && summary.commentCount > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <MessageSquare size={12} className="text-[#6F6A7A] dark:text-[#948F9E]" />
                              {summary.commentCount}
                            </span>
                          )}
                        </div>
                        {distanceKm !== null && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#161517] dark:text-[#F7F6F2]">
                            <MapPin size={11} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                            {formatDistanceCompact(distanceKm, lang)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <BusinessDetailModal
        business={selectedBusinessDetail}
        onClose={() => setSelectedBusinessDetail(null)}
        lang={lang}
        userLocation={userLocation}
      />

      {/* Full Visitor Passport Modal */}
      {showPassportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#161517]/65 p-3 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E2DFE7] bg-[#F7F6F2] p-4 shadow-2xl dark:border-[#34313A] dark:bg-[#161517]">
            <button
              type="button"
              onClick={() => setShowPassportModal(false)}
              aria-label={t.closeLabel}
              className="absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-[#E2DFE7] bg-white text-[#161517] shadow-xs hover:bg-[#EFECE6] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:hover:bg-[#28262C] cursor-pointer"
            >
              <X size={18} />
            </button>
            <VisitorPassport
              allPlaces={allPlaces}
              visitedIds={visitedIds}
              lang={lang}
              variant="full"
            />
          </div>
        </div>
      )}
    </div>
  );
};
