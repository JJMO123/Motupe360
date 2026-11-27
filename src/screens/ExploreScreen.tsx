import { Search, X } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { getPlaceText, Place, PlaceCategory, places } from '../data/places';
import { Language, uiText } from '../i18n/translations';

type ExploreScreenProps = {
  onSelectPlace: (place: Place) => void;
  lang: Language;
};

type CategoryFilter = 'all' | PlaceCategory;

export const ExploreScreen: React.FC<ExploreScreenProps> = ({ onSelectPlace, lang }) => {
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const t = uiText[lang];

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

  const filteredPlaces = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return places.filter((place) => {
      const matchesCategory =
        selectedCategory === 'all' || place.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!query) return true;
      const localized = getPlaceText(place, lang);
      return (
        localized.name.toLowerCase().includes(query) ||
        localized.description.toLowerCase().includes(query)
      );
    });
  }, [selectedCategory, searchQuery, lang]);

  return (
    <div className="min-h-screen bg-[#faf9f8] px-4 pt-2 pb-24">
      <div className="mx-auto max-w-2xl">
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

        {/* Category Filter Bar */}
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

        {/* Place Cards */}
        {filteredPlaces.length === 0 ? (
          <div className="rounded-2xl bg-white p-8 text-center text-sm text-[#666666] shadow-xs">
            {t.noSearchResults}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {filteredPlaces.map((item) => {
              const localized = getPlaceText(item, lang);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectPlace(item)}
                  className="w-full overflow-hidden rounded-2xl bg-white text-left shadow-[0_4px_12px_rgba(0,0,0,0.08)] transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer"
                >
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
