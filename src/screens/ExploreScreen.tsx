import {
  CheckCircle2,
  Clock,
  Compass,
  LocateFixed,
  MapPin,
  MessageSquare,
  Navigation,
  Route,
  Search,
  Star,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { VisitorPassport } from '../components/VisitorPassport';
import { getCityById } from '../data/cities';
import {
  getCoordinates,
  getPlaceText,
  Place,
  PlaceCategory,
  suggestedRoutes,
} from '../data/places';
import { Language, uiText } from '../i18n/translations';
import { fetchPlaceEngagementSummaries, PlaceEngagementSummary } from '../utils/cloudSync';
import {
  formatDistanceCompact,
  GeoCoords,
  haversineKm,
  useAllPlaces,
} from '../utils/customPlaces';
import { getVisitedPlaceIds, STORAGE_UPDATED_EVENT } from '../utils/storage';

type ExploreScreenProps = {
  onSelectPlace: (place: Place) => void;
  lang: Language;
  activeCityId: string;
  onSelectCity: (cityId: string) => void;
  onDetectedLocation?: (coords: GeoCoords) => void;
};

type CategoryFilter = 'all' | PlaceCategory;

export const ExploreScreen: React.FC<ExploreScreenProps> = ({
  onSelectPlace,
  lang,
  activeCityId,
  onSelectCity,
  onDetectedLocation,
}) => {
  const { allPlaces } = useAllPlaces();
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [visitedIds, setVisitedIds] = useState<string[]>(() => getVisitedPlaceIds());
  const [summaries, setSummaries] = useState<Record<string, PlaceEngagementSummary>>({});
  const [userLocation, setUserLocation] = useState<GeoCoords | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [showPassportModal, setShowPassportModal] = useState(false);
  const t = uiText[lang];
  const activeCity = useMemo(() => getCityById(activeCityId), [activeCityId]);

  useEffect(() => {
    setSelectedRouteId(null);
    setSelectedCategory('all');
    setSearchQuery('');
  }, [activeCityId]);

  useEffect(() => {
    const onStorageUpdated = () => {
      setVisitedIds(getVisitedPlaceIds());
    };
    window.addEventListener(STORAGE_UPDATED_EVENT, onStorageUpdated);
    return () => window.removeEventListener(STORAGE_UPDATED_EVENT, onStorageUpdated);
  }, []);

  useEffect(() => {
    let active = true;
    void fetchPlaceEngagementSummaries().then((data) => {
      if (active) setSummaries(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const categories: { key: CategoryFilter; label: string }[] = [
    { key: 'all', label: t.allCategories },
    { key: 'culture', label: t.catCulture },
    { key: 'nature', label: t.catNature },
    { key: 'religious', label: t.catReligious },
  ];

  const categoryLabelMap: Record<PlaceCategory, string> = {
    culture: t.catCulture,
    nature: t.catNature,
    religious: t.catReligious,
  };

  const cityPlaces = useMemo(
    () => allPlaces.filter((p) => (p.cityId || 'motupe') === activeCityId),
    [allPlaces, activeCityId]
  );

  const activeRoute = useMemo(
    () =>
      activeCityId === 'motupe'
        ? suggestedRoutes.find((r) => r.id === selectedRouteId) ?? null
        : null,
    [activeCityId, selectedRouteId]
  );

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
    const query = searchQuery.trim().toLowerCase();

    let baseList = cityPlaces;
    if (activeRoute) {
      baseList = activeRoute.placeIds
        .map((id) => cityPlaces.find((p) => p.id === id))
        .filter((p): p is Place => Boolean(p));
    }

    const filtered = baseList.filter((place) => {
      const matchesCategory =
        activeRoute !== null ||
        selectedCategory === 'all' ||
        place.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!query) return true;
      const localized = getPlaceText(place, lang);
      return (
        localized.name.toLowerCase().includes(query) ||
        localized.description.toLowerCase().includes(query)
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
  }, [cityPlaces, selectedCategory, activeRoute, searchQuery, lang, userLocation]);

  return (
    <div className="min-h-screen bg-[#FAF9F6] px-4 pt-5 pb-24 text-[#1C1917] sm:px-6">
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
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#78716C]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === 'en'
                  ? `Search 360° places in ${activeCity.shortName}...`
                  : `Buscar en ${activeCity.shortName}...`
              }
              className="w-full rounded-2xl border border-[#E7E5E4] bg-white py-3.5 pr-10 pl-11 text-sm text-[#1C1917] shadow-[0_8px_24px_rgba(28,25,23,0.06)] placeholder:text-[#78716C] focus:border-[#F97316] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-[#57534E] hover:bg-[#F5F5F4] cursor-pointer"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Suggested 1-Day Routes (Motupe circuit) */}
        {activeCityId === 'motupe' && cityPlaces.length > 0 && (
          <div className="mb-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#1C1917] uppercase">
                <Route size={14} className="text-[#F97316]" />
                {t.suggestedRoutes}
              </span>
              {activeRoute && (
                <button
                  type="button"
                  onClick={() => setSelectedRouteId(null)}
                  className="text-xs font-bold text-[#EA580C] hover:underline cursor-pointer"
                >
                  {t.clearRoute}
                </button>
              )}
            </div>
            <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
              {suggestedRoutes.map((route) => {
                const isSelected = selectedRouteId === route.id;
                return (
                  <button
                    key={route.id}
                    type="button"
                    onClick={() => setSelectedRouteId(isSelected ? null : route.id)}
                    className={`flex shrink-0 flex-col items-start rounded-xl px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#1C1917] text-white'
                        : 'border border-[#E7E5E4] bg-white text-[#1C1917] hover:border-[#FDBA74] hover:bg-[#FFF7ED]'
                    }`}
                  >
                    <span className="text-xs font-semibold whitespace-nowrap">
                      {route.title[lang]}
                    </span>
                    <span
                      className={`mt-0.5 flex items-center gap-1 text-[11px] tabular-nums ${
                        isSelected ? 'text-[#FDBA74]' : 'text-[#57534E]'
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
        {!activeRoute && cityPlaces.length > 0 && (
          <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={handleToggleNearMe}
              disabled={locating}
              className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                userLocation
                  ? 'bg-[#EA580C] text-white hover:bg-[#C2410C]'
                  : 'border border-[#E7E5E4] bg-white text-[#1C1917] hover:border-[#FDBA74] hover:bg-[#FFF7ED]'
              }`}
            >
              <LocateFixed
                size={14}
                className={
                  locating
                    ? 'animate-spin text-[#F97316]'
                    : userLocation
                      ? 'text-white'
                      : 'text-[#F97316]'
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
                      ? 'bg-[#1C1917] text-white'
                      : 'border border-[#E7E5E4] bg-white text-[#57534E] hover:border-[#FDBA74] hover:text-[#1C1917]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        )}

        {geoError && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-[#FDBA74] bg-[#FFF7ED] px-3.5 py-2 text-xs font-medium text-[#C2410C]">
            <span>{geoError}</span>
            <button
              type="button"
              onClick={() => setGeoError(null)}
              className="ml-2 rounded-full p-0.5 text-[#C2410C] transition-colors hover:bg-[#FFEDD5] cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {userLocation && !activeRoute && cityPlaces.length > 0 && (
          <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-[#1C1917]">
            <MapPin size={13} className="text-[#F97316]" />
            <span>{t.nearMeSortedHint}</span>
          </p>
        )}

        {/* Place Cards Grid or Expansion City Preview Spots */}
        {cityPlaces.length === 0 ? (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-2xl border border-[#FDBA74] bg-white shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
              <div className="relative h-44 w-full sm:h-52">
                <img
                  src={activeCity.heroImage}
                  alt={`${activeCity.name}, ${activeCity.department}`}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#1C1917]/80 via-[#1C1917]/25 to-transparent" />
                <div className="absolute right-4 bottom-3 left-4 flex items-end justify-between gap-2 text-white">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#1C1917]/60 px-2.5 py-0.5 text-[11px] font-bold text-[#FDBA74] backdrop-blur-md">
                      <Compass size={12} />
                      {activeCity.name} · {activeCity.department}
                    </span>
                    <p className="font-display mt-1 text-base font-bold sm:text-lg">
                      {activeCity.tagline[lang]}
                    </p>
                  </div>
                  {activeCity.heroCredit && (
                    <span className="rounded-md bg-[#1C1917]/55 px-2 py-0.5 text-[10px] font-medium text-white/85 backdrop-blur-xs">
                      {activeCity.heroCredit}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
                <div className="max-w-xl">
                  <h2 className="font-display text-lg font-bold text-[#1C1917] sm:text-xl">
                    {t.cityEmptyExploreTitle}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#57534E] sm:text-sm">
                    {t.cityEmptyExploreDesc}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectCity('motupe')}
                  className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#EA580C] px-4 text-xs font-bold text-white transition-colors hover:bg-[#C2410C] cursor-pointer"
                >
                  <Compass size={14} />
                  <span>{t.cityJumpToMotupe}</span>
                </button>
              </div>
            </div>

            {activeCity.previewSpots.length > 0 && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {activeCity.previewSpots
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
                      className="flex flex-col justify-between rounded-2xl border border-[#E7E5E4] bg-white p-4 shadow-[0_8px_24px_rgba(28,25,23,0.06)]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold tracking-wide text-[#EA580C]">
                            {spot.category[lang]}
                          </span>
                          <span className="rounded-full border border-[#E7E5E4] bg-[#FAF9F6] px-2 py-0.5 text-[10px] font-bold text-[#57534E]">
                            {t.cityPreviewBadge}
                          </span>
                        </div>
                        <h3 className="font-display mt-1.5 text-base font-bold text-[#1C1917]">
                          {spot.name[lang]}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">
                          {spot.summary[lang]}
                        </p>
                      </div>

                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${spot.latitude},${spot.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-4 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-3 text-xs font-bold text-[#1C1917] transition-colors hover:border-[#FDBA74] hover:bg-[#FFF7ED]"
                      >
                        <Navigation size={13} className="text-[#F97316]" />
                        <span>{t.directions}</span>
                      </a>
                    </div>
                  ))}
              </div>
            )}
          </div>
        ) : filteredPlaces.length === 0 ? (
          <div className="rounded-2xl border border-[#E7E5E4] bg-white p-10 text-center text-sm text-[#57534E] shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
            {t.noSearchResults}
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

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectPlace(item)}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#E7E5E4] bg-white text-left shadow-[0_8px_24px_rgba(28,25,23,0.06)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#FDBA74] hover:shadow-[0_12px_28px_rgba(28,25,23,0.1)] active:scale-[0.99] cursor-pointer"
                >
                  {activeRoute && (
                    <span className="absolute top-3 left-3 z-10 rounded-lg border border-white/15 bg-[#1C1917]/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
                      {t.routeStep} {idx + 1}
                    </span>
                  )}

                  {isVisited ? (
                    <span className="absolute top-3 right-3 z-10 flex items-center gap-1 rounded-full border border-white/15 bg-[#1C1917]/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
                      <CheckCircle2 size={12} className="text-[#F97316]" />
                      {t.visitedBadge}
                    </span>
                  ) : (
                    <span className="absolute top-3 right-3 z-10 rounded-full border border-[#FDBA74] bg-[#FFF7ED] px-2.5 py-0.5 text-[11px] font-bold text-[#EA580C]">
                      360°
                    </span>
                  )}

                  <div className="relative h-52 w-full overflow-hidden bg-[#1C1917]">
                    <img
                      src={item.thumbnail}
                      alt={localized.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      loading="lazy"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#1C1917]/45 to-transparent"
                    />
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold tracking-wide text-[#EA580C]">
                          {categoryLabelMap[item.category]}
                        </span>
                        {isVisited && (
                          <span className="rounded-full border border-[#FDBA74] bg-[#FFF7ED] px-2 py-0.5 text-[10px] font-bold text-[#EA580C]">
                            360°
                          </span>
                        )}
                      </div>

                      <h2 className="font-display mt-1 text-lg font-bold leading-snug text-[#1C1917]">
                        {localized.name}
                      </h2>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#57534E] sm:text-sm">
                        {localized.description}
                      </p>
                      {externalAuthor && (
                        <p className="mt-2 truncate text-[11px] font-semibold text-[#78716C]">
                          {lang === 'en' ? '360° by' : '360° por'}{' '}
                          <span className="text-[#1C1917]">{externalAuthor}</span>
                        </p>
                      )}
                    </div>

                    {(distanceKm !== null ||
                      (summary && (summary.ratingCount > 0 || summary.commentCount > 0))) && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E4] pt-2.5 text-xs font-semibold tabular-nums text-[#57534E]">
                        <div className="flex items-center gap-3">
                          {summary && summary.ratingCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-[#1C1917]">
                              <Star size={12} color="#F97316" fill="#F97316" />
                              {summary.averageRating.toFixed(1)} ({summary.ratingCount})
                            </span>
                          )}
                          {summary && summary.commentCount > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <MessageSquare size={12} className="text-[#78716C]" />
                              {summary.commentCount}
                            </span>
                          )}
                        </div>
                        {distanceKm !== null && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1C1917]">
                            <MapPin size={11} className="text-[#F97316]" />
                            {formatDistanceCompact(distanceKm, lang)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Full Visitor Passport Modal */}
      {showPassportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/60 p-3 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-[#FAF9F6] p-4 shadow-2xl">
            <button
              type="button"
              onClick={() => setShowPassportModal(false)}
              aria-label={t.closeLabel}
              className="absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-[#E7E5E4] bg-white text-[#1C1917] shadow-xs hover:bg-[#FFF7ED] cursor-pointer"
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
