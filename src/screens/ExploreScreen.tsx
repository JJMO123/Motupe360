import { CheckCircle2, Clock, MessageSquare, Route, Search, Star, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  getPlaceText,
  Place,
  PlaceCategory,
  places,
  suggestedRoutes,
} from '../data/places';
import { Language, uiText } from '../i18n/translations';
import {
  fetchPlaceEngagementSummaries,
  PlaceEngagementSummary,
} from '../utils/cloudSync';
import { getVisitedPlaceIds, STORAGE_UPDATED_EVENT } from '../utils/storage';

type ExploreScreenProps = {
  onSelectPlace: (place: Place) => void;
  lang: Language;
};

type CategoryFilter = 'all' | PlaceCategory;

export const ExploreScreen: React.FC<ExploreScreenProps> = ({ onSelectPlace, lang }) => {
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [visitedIds, setVisitedIds] = useState<string[]>(() => getVisitedPlaceIds());
  const [summaries, setSummaries] = useState<Record<string, PlaceEngagementSummary>>({});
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

  const filteredPlaces = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    let baseList = places;
    if (activeRoute) {
      baseList = activeRoute.placeIds
        .map((id) => places.find((p) => p.id === id))
        .filter((p): p is Place => Boolean(p));
    }

    return baseList.filter((place) => {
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
  }, [selectedCategory, activeRoute, searchQuery, lang]);

  const visitedCount = visitedIds.length;
  const progressPercent = Math.round((visitedCount / places.length) * 100);

  return (
    <div className="min-h-screen bg-[#f8f7f4] px-4 pt-5 pb-24 sm:px-6">
      <div className="mx-auto max-w-5xl">
        {/* Top Row: Travel Progress + Search */}
        <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-12 md:items-center">
          <div className="rounded-2xl border border-[#eae6df] bg-white px-4 py-3 md:col-span-5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-[#1c1611]">
                <CheckCircle2 size={15} className="text-emerald-600" />
                <span className="tabular-nums">
                  {visitedCount} / {places.length}
                </span>{' '}
                {t.visitedProgress}
              </span>
              <span className="font-bold tabular-nums text-[#ef8606]">
                {progressPercent}%
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#f0ece6]">
              <div
                className="h-full rounded-full bg-[#ef8606] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <div className="relative md:col-span-7">
            <Search
              size={18}
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#8c8277]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full rounded-2xl border border-[#eae6df] bg-white py-3.5 pr-10 pl-11 text-sm text-[#1c1611] placeholder:text-[#8c8277] focus:border-[#ef8606] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-[#8c8277] hover:bg-[#f8f7f4] cursor-pointer"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Suggested 1-Day Routes */}
        <div className="mb-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#5c5349]">
              <Route size={14} className="text-[#ef8606]" />
              {t.suggestedRoutes}
            </span>
            {activeRoute && (
              <button
                type="button"
                onClick={() => setSelectedRouteId(null)}
                className="text-xs font-semibold text-[#ef8606] hover:underline cursor-pointer"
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
                  className={`flex shrink-0 flex-col items-start rounded-xl px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#1c1611] text-white'
                      : 'border border-[#eae6df] bg-white text-[#1c1611] hover:bg-[#f1eee8]'
                  }`}
                >
                  <span className="text-xs font-semibold whitespace-nowrap">
                    {route.title[lang]}
                  </span>
                  <span
                    className={`mt-0.5 flex items-center gap-1 text-[11px] tabular-nums ${
                      isSelected ? 'text-[#f8ba5c]' : 'text-[#7c7267]'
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

        {/* Category Filter Strip */}
        {!activeRoute && (
          <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1">
            {categories.map((cat) => {
              const active = selectedCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setSelectedCategory(cat.key)}
                  className={`min-h-[40px] shrink-0 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#ef8606] text-white'
                      : 'border border-[#eae6df] bg-white text-[#5c5349] hover:bg-[#f1eee8]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Place Cards Grid */}
        {filteredPlaces.length === 0 ? (
          <div className="rounded-2xl border border-[#eae6df] bg-white p-10 text-center text-sm text-[#5c5349]">
            {t.noSearchResults}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredPlaces.map((item, idx) => {
              const localized = getPlaceText(item, lang);
              const isVisited = visitedIds.includes(item.id);
              const summary = summaries[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectPlace(item)}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#eae6df] bg-white text-left transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer"
                >
                  {activeRoute && (
                    <span className="absolute top-3 left-3 z-10 rounded-lg bg-[#1c1611]/85 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                      {t.routeStep} {idx + 1}
                    </span>
                  )}

                  {isVisited && (
                    <span className="absolute top-3 right-3 z-10 flex items-center gap-1 rounded-lg bg-emerald-600/90 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
                      <CheckCircle2 size={12} />
                      {t.visitedBadge}
                    </span>
                  )}

                  <div className="relative h-52 w-full overflow-hidden bg-[#1c1611]">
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
                        <span className="font-semibold text-[#ef8606]">
                          {categoryLabelMap[item.category]}
                        </span>
                        <span className="text-[11px] font-medium text-[#8c8277]">
                          360°
                        </span>
                      </div>

                      <h2 className="font-display mt-1 text-lg font-semibold leading-snug text-[#1c1611]">
                        {localized.name}
                      </h2>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#5c5349] sm:text-sm">
                        {localized.description}
                      </p>
                    </div>

                    {summary && (summary.ratingCount > 0 || summary.commentCount > 0) && (
                      <div className="mt-3 flex items-center gap-3 border-t border-[#f2efe9] pt-2.5 text-xs font-semibold tabular-nums text-[#5c5349]">
                        {summary.ratingCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-[#1c1611]">
                            <Star size={12} color="#ef8606" fill="#ef8606" />
                            {summary.averageRating.toFixed(1)} ({summary.ratingCount})
                          </span>
                        )}
                        {summary.commentCount > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <MessageSquare size={12} className="text-[#ef8606]" />
                            {summary.commentCount}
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
    </div>
  );
};
