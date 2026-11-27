import { Bookmark, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { getPlaceText, places } from '../data/places';
import { Language, uiText } from '../i18n/translations';
import { getSavedPlaces, removeSavedPlace, SavedPlaceItem } from '../utils/storage';

type GalleryScreenProps = {
  onSelectPlaceId: (id: string) => void;
  lang: Language;
};

export const GalleryScreen: React.FC<GalleryScreenProps> = ({
  onSelectPlaceId,
  lang,
}) => {
  const [savedPlaces, setSavedPlaces] = useState<SavedPlaceItem[]>([]);
  const t = uiText[lang];

  useEffect(() => {
    setSavedPlaces(getSavedPlaces());
  }, []);

  const handleRemove = (id: string, event: React.MouseEvent) => {
    event.stopPropagation();
    const updated = removeSavedPlace(id);
    setSavedPlaces(updated);
  };

  if (savedPlaces.length === 0) {
    return (
      <div className="flex min-h-[75vh] flex-col items-center justify-center bg-[#faf9f8] px-5 pb-20 text-center">
        <Bookmark size={64} className="text-[#cccccc]" strokeWidth={1.5} />
        <h2 className="mt-4 text-xl font-bold text-[#333333]">{t.savedEmptyTitle}</h2>
        <p className="mt-2 text-sm text-[#666666]">{t.savedEmptySubtitle}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf9f8] px-4 pt-2 pb-24">
      <div className="mx-auto flex max-w-2xl flex-col gap-3">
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
                onClick={(e) => handleRemove(item.id, e)}
                aria-label={`${t.removeAriaPrefix} ${displayName} ${t.removeAriaSuffix}`}
                className="ml-2 rounded-full p-2 text-[#c44444] transition-colors hover:bg-red-50 cursor-pointer"
              >
                <Trash2 size={22} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
