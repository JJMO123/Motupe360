import {
  CheckCircle2,
  Clock,
  LocateFixed,
  MapPin,
  MessageSquare,
  Route,
  Search,
  Star,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { VisitorPassport } from '../components/VisitorPassport';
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
};

type CategoryFilter = 'all' | PlaceCategory;

export const ExploreScreen: React.FC<ExploreScreenProps> = ({ onSelectPlace, lang }) => {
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

  const activeRoute = useMemo(
    () => suggestedRoutes.find((r) => r.id === selectedRouteId) ?? null,
    [selectedRouteId]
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
        setUserLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setLocating(false);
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

    let baseList = allPlaces;
    if (activeRoute) {
      baseList = activeRoute.placeIds
        .map((id) => allPlaces.find((p) => p.id === id))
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
  }, [allPlaces, selectedCategory, activeRoute, searchQuery, lang, userLocation]);

  return (
    <div className="min-h-screen bg-[#f7f7f8] px-4 pt-5 pb-24 text-[#111318] sm:px-6">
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
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#6e7585]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full rounded-2xl border border-[#e5e7ec] bg-white py-3.5 pr-10 pl-11 text-sm text-[#111318] shadow-[0_2px_10px_rgba(17,19,24,0.03)] placeholder:text-[#6e7585] focus:border-[#ef8606] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-[#6e7585] hover:bg-[#f1f2f5] cursor-pointer"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Suggested 1-Day Routes */}
        <div className="mb-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#111318] uppercase">
              <Route size={14} className="text-[#ef8606]" />
              {t.suggestedRoutes}
            </span>
            {activeRoute && (
              <button
                type="button"
                onClick={() => setSelectedRouteId(null)}
                className="text-xs font-bold text-[#ef8606] hover:underline cursor-pointer"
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
                      ? 'bg-[#111318] text-white'
                      : 'border border-[#e5e7ec] bg-white text-[#111318] hover:border-[#111318]/25 hover:bg-[#fcfcfd]'
                  }`}
                >
                  <span className="text-xs font-semibold whitespace-nowrap">
                    {route.title[lang]}
                  </span>
                  <span
                    className={`mt-0.5 flex items-center gap-1 text-[11px] tabular-nums ${
                      isSelected ? 'text-[#f8ba5c]' : 'text-[#4a505c]'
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

        {/* Category Filter + Near Me GPS Strip */}
        {!activeRoute && (
          <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={handleToggleNearMe}
              disabled={locating}
              className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                userLocation
                  ? 'bg-[#ef8606] text-white'
                  : 'border border-[#e5e7ec] bg-white text-[#111318] hover:border-[#111318]/25 hover:bg-[#f1f2f5]'
              }`}
            >
              <LocateFixed
                size={14}
                className={
                  locating
                    ? 'animate-spin text-[#ef8606]'
                    : userLocation
                      ? 'text-white'
                      : 'text-[#ef8606]'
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
                      ? 'bg-[#111318] text-white'
                      : 'border border-[#e5e7ec] bg-white text-[#4a505c] hover:border-[#111318]/25 hover:text-[#111318]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        )}

        {geoError && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-[#ef8606]/30 bg-[#fff6eb] px-3.5 py-2 text-xs font-medium text-[#9a4d00]">
            <span>{geoError}</span>
            <button
              type="button"
              onClick={() => setGeoError(null)}
              className="ml-2 rounded-full p-0.5 text-[#9a4d00] transition-colors hover:bg-[#ef8606]/15 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {userLocation && !activeRoute && (
          <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-[#111318]">
            <MapPin size={13} className="text-[#ef8606]" />
            <span>{t.nearMeSortedHint}</span>
          </p>
        )}

        {/* Place Cards Grid */}
        {filteredPlaces.length === 0 ? (
          <div className="rounded-2xl border border-[#e5e7ec] bg-white p-10 text-center text-sm text-[#4a505c]">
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

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectPlace(item)}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#e5e7ec] bg-white text-left shadow-[0_2px_10px_rgba(17,19,24,0.03)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#ef8606]/70 hover:shadow-[0_14px_28px_-14px_rgba(17,19,24,0.16)] active:scale-[0.99] cursor-pointer"
                >
                  {activeRoute && (
                    <span className="absolute top-3 left-3 z-10 rounded-lg bg-[#111318]/88 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                      {t.routeStep} {idx + 1}
                    </span>
                  )}

                  {isVisited && (
                    <span className="absolute top-3 right-3 z-10 flex items-center gap-1 rounded-lg bg-[#111318]/90 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                      <CheckCircle2 size={12} className="text-[#ef8606]" />
                      {t.visitedBadge}
                    </span>
                  )}

                  <div className="relative h-52 w-full overflow-hidden bg-[#111318]">
                    <img
                      src={item.thumbnail}
                      alt={localized.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      loading="lazy"
                    />
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold tracking-wide text-[#ef8606]">
                          {categoryLabelMap[item.category]}
                        </span>
                        <span className="text-[11px] font-bold text-[#111318]">
                          360°
                        </span>
                      </div>

                      <h2 className="font-display mt-1 text-lg font-semibold leading-snug text-[#111318]">
                        {localized.name}
                      </h2>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#4a505c] sm:text-sm">
                        {localized.description}
                      </p>
                    </div>

                    {(distanceKm !== null ||
                      (summary && (summary.ratingCount > 0 || summary.commentCount > 0))) && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#eceef2] pt-2.5 text-xs font-semibold tabular-nums text-[#4a505c]">
                        <div className="flex items-center gap-3">
                          {summary && summary.ratingCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-[#111318]">
                              <Star size={12} color="#ef8606" fill="#ef8606" />
                              {summary.averageRating.toFixed(1)} ({summary.ratingCount})
                            </span>
                          )}
                          {summary && summary.commentCount > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <MessageSquare size={12} className="text-[#6e7585]" />
                              {summary.commentCount}
                            </span>
                          )}
                        </div>
                        {distanceKm !== null && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#111318]">
                            <MapPin size={11} className="text-[#ef8606]" />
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-[#f7f7f8] p-4 shadow-2xl">
            <button
              type="button"
              onClick={() => setShowPassportModal(false)}
              aria-label={t.closeLabel}
              className="absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#111318] shadow-xs hover:bg-[#f1f2f5] cursor-pointer"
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
