import { Bookmark, CheckCircle2, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { getPlaceText, places } from '../data/places';
import { Language, uiText } from '../i18n/translations';
import {
  getSavedPlaces,
  getVisitedPlaceIds,
  removeSavedPlace,
  SavedPlaceItem,
  toggleVisitedPlace,
} from '../utils/storage';

type GalleryScreenProps = {
  onSelectPlaceId: (id: string) => void;
  lang: Language;
};

type SavedSection = 'favorites' | 'visited';

export const GalleryScreen: React.FC<GalleryScreenProps> = ({
  onSelectPlaceId,
  lang,
}) => {
  const [section, setSection] = useState<SavedSection>('favorites');
  const [savedPlaces, setSavedPlaces] = useState<SavedPlaceItem[]>([]);
  const [visitedIds, setVisitedIds] = useState<string[]>([]);
  const t = uiText[lang];

  useEffect(() => {
    setSavedPlaces(getSavedPlaces());
    setVisitedIds(getVisitedPlaceIds());
  }, []);

  const handleRemoveSaved = (id: string, event: React.MouseEvent) => {
    event.stopPropagation();
    const updated = removeSavedPlace(id);
    setSavedPlaces(updated);
  };

  const handleRemoveVisited = (id: string, event: React.MouseEvent) => {
    event.stopPropagation();
    toggleVisitedPlace(id);
    setVisitedIds(getVisitedPlaceIds());
  };

  const visitedPlaces = places.filter((p) => visitedIds.includes(p.id));

  return (
    <div className="min-h-screen bg-[#faf9f8] px-4 pt-2 pb-24">
      <div className="mx-auto max-w-2xl">
        {/* Favorites / Visited Toggle */}
        <div className="mb-4 flex rounded-xl border border-[#e6e2dc] bg-white p-1">
          <button
            type="button"
            onClick={() => setSection('favorites')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
              section === 'favorites'
                ? 'bg-[#ef8606] text-white'
                : 'text-[#666666] hover:bg-neutral-50'
            }`}
          >
            <Bookmark size={14} />
            <span>
              {t.savedTabFavorites} ({savedPlaces.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSection('visited')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer ${
              section === 'visited'
                ? 'bg-[#ef8606] text-white'
                : 'text-[#666666] hover:bg-neutral-50'
            }`}
          >
            <CheckCircle2 size={14} />
            <span>
              {t.savedTabVisited} ({visitedPlaces.length}/{places.length})
            </span>
          </button>
        </div>

        {section === 'favorites' &&
          (savedPlaces.length === 0 ? (
            <div className="flex min-h-[60vh] flex-col items-center justify-center px-5 text-center">
              <Bookmark size={60} className="text-[#cccccc]" strokeWidth={1.5} />
              <h2 className="mt-4 text-lg font-bold text-[#333333]">
                {t.savedEmptyTitle}
              </h2>
              <p className="mt-2 text-sm text-[#666666]">{t.savedEmptySubtitle}</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {savedPlaces.map((item) => {
                const matchedPlace = places.find((p) => p.id === item.id);
                const displayName = matchedPlace
                  ? getPlaceText(matchedPlace, lang).name
                  : item.name;
                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectPlaceId(item.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectPlaceId(item.id);
                      }
                    }}
                    className="flex items-center rounded-xl bg-white p-3 shadow-[0_2px_8px_rgba(0,0,0,0.08)] transition-colors hover:bg-neutral-50 cursor-pointer"
                  >
                    <img
                      src={item.thumbnail}
                      alt={displayName}
                      className="h-[50px] w-[50px] shrink-0 rounded-lg bg-[#eeeeee] object-cover"
                    />
                    <div className="ml-3 min-w-0 flex-1">
                      <h3 className="truncate text-base font-semibold text-[#1d1d1d]">
                        {displayName}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleRemoveSaved(item.id, e)}
                      aria-label={`${t.removeAriaPrefix} ${displayName} ${t.removeAriaSuffix}`}
                      className="ml-2 rounded-full p-2 text-[#c44444] transition-colors hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 size={22} />
                    </button>
                  </div>
                );
              })}
            </div>
          ))}

        {section === 'visited' &&
          (visitedPlaces.length === 0 ? (
            <div className="flex min-h-[60vh] flex-col items-center justify-center px-5 text-center">
              <CheckCircle2 size={60} className="text-[#cccccc]" strokeWidth={1.5} />
              <h2 className="mt-4 text-lg font-bold text-[#333333]">
                {t.visitedEmptyTitle}
              </h2>
              <p className="mt-2 text-sm text-[#666666]">{t.visitedEmptySubtitle}</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {visitedPlaces.map((place) => {
                const displayName = getPlaceText(place, lang).name;
                return (
                  <div
                    key={place.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectPlaceId(place.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectPlaceId(place.id);
                      }
                    }}
                    className="flex items-center rounded-xl bg-white p-3 shadow-[0_2px_8px_rgba(0,0,0,0.08)] transition-colors hover:bg-neutral-50 cursor-pointer"
                  >
                    <img
                      src={place.thumbnail}
                      alt={displayName}
                      className="h-[50px] w-[50px] shrink-0 rounded-lg bg-[#eeeeee] object-cover"
                    />
                    <div className="ml-3 min-w-0 flex-1">
                      <h3 className="truncate text-base font-semibold text-[#1d1d1d]">
                        {displayName}
                      </h3>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                        <CheckCircle2 size={12} />
                        {t.visitedBadge}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleRemoveVisited(place.id, e)}
                      aria-label={`${t.removeAriaPrefix} ${displayName}`}
                      className="ml-2 rounded-full p-2 text-[#888888] transition-colors hover:bg-neutral-100 cursor-pointer"
                    >
                      <Trash2 size={20} />
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
      </div>
    </div>
  );
};
