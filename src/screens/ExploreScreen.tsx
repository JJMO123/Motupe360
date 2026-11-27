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
    <div className="min-h-screen bg-[#faf9f8] px-4 pt-2 pb-24">
      <div className="mx-auto max-w-2xl">
        {/* Travel Progress Bar */}
        <div className="mb-3 rounded-xl border border-[#ece8e1] bg-white px-3.5 py-2.5 shadow-2xs">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-bold text-[#231a0f]">
              <CheckCircle2 size={15} className="text-emerald-600" />
              {visitedCount} / {places.length} {t.visitedProgress}
            </span>
            <span className="font-bold text-[#ef8606]">{progressPercent}%</span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#f0ece6]">
            <div
              className="h-full rounded-full bg-[#ef8606] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Search Input */}
        <div className="relative mb-3">
          <Search
            size={18}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#888888]"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full rounded-xl border border-[#e6e2dc] bg-white py-2.5 pr-9 pl-10 text-sm text-[#1d1d1d] placeholder:text-[#999999] focus:border-[#ef8606] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-[#888888] hover:bg-neutral-100 cursor-pointer"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* Suggested 1-Day Routes */}
        <div className="mb-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#555555]">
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
          <div className="flex gap-2 overflow-x-auto pb-1">
            {suggestedRoutes.map((route) => {
              const isSelected = selectedRouteId === route.id;
              return (
                <button
                  key={route.id}
                  type="button"
                  onClick={() => setSelectedRouteId(isSelected ? null : route.id)}
                  className={`flex shrink-0 flex-col items-start rounded-xl px-3 py-2 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#231a0f] text-white'
                      : 'border border-[#e6e2dc] bg-white text-[#1d1d1d] hover:bg-neutral-50'
                  }`}
                >
                  <span className="text-xs font-bold">{route.title[lang]}</span>
                  <span
                    className={`mt-0.5 flex items-center gap-1 text-[11px] ${
                      isSelected ? 'text-[#ef8606]' : 'text-[#777777]'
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

        {/* Category Filter Bar */}
        {!activeRoute && (
          <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
            {categories.map((cat) => {
              const active = selectedCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setSelectedCategory(cat.key)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#ef8606] text-white'
                      : 'border border-[#e6e2dc] bg-white text-[#555555] hover:bg-neutral-50'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Place Cards */}
        {filteredPlaces.length === 0 ? (
          <div className="rounded-2xl bg-white p-8 text-center text-sm text-[#666666] shadow-xs">
            {t.noSearchResults}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {filteredPlaces.map((item, idx) => {
              const localized = getPlaceText(item, lang);
              const isVisited = visitedIds.includes(item.id);
              const summary = summaries[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectPlace(item)}
                  className="relative w-full overflow-hidden rounded-2xl bg-white text-left shadow-[0_4px_12px_rgba(0,0,0,0.08)] transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer"
                >
                  {activeRoute && (
                    <span className="absolute top-3 left-3 z-10 rounded-full bg-[#231a0f]/85 px-3 py-1 text-xs font-bold text-white backdrop-blur-xs">
                      {t.routeStep} {idx + 1}
                    </span>
                  )}

                  {isVisited && (
                    <span className="absolute top-3 right-3 z-10 flex items-center gap-1 rounded-full bg-emerald-600/90 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
                      <CheckCircle2 size={13} />
                      {t.visitedBadge}
                    </span>
                  )}

                  <img
                    src={item.thumbnail}
                    alt={localized.name}
                    className="h-56 w-full object-cover sm:h-64"
                    loading="lazy"
                  />
                  <div className="p-3.5">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <h2 className="text-[17px] font-semibold text-[#1d1d1d]">
                        {localized.name}
                      </h2>
                      <span className="shrink-0 text-[11px] font-semibold text-[#ef8606]">
                        {categoryLabelMap[item.category]}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-sm text-[#666666]">
                      {localized.description}
                    </p>

                    {summary && (summary.ratingCount > 0 || summary.commentCount > 0) && (
                      <div className="mt-2.5 flex items-center gap-3 border-t border-[#f3f0eb] pt-2 text-[11px] font-semibold text-[#666666]">
                        {summary.ratingCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-[#231a0f]">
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
