import { Bookmark, CheckCircle2, Cloud, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { VisitorPassport } from '../components/VisitorPassport';
import { useAuth } from '../context/AuthContext';
import { getPlaceText } from '../data/places';
import { Language, uiText } from '../i18n/translations';
import { pushUserProgressToCloud } from '../utils/cloudSync';
import { useAllPlaces } from '../utils/customPlaces';
import {
  getSavedPlaces,
  getVisitedPlaceIds,
  removeSavedPlace,
  SavedPlaceItem,
  STORAGE_UPDATED_EVENT,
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
  const { user } = useAuth();
  const { allPlaces } = useAllPlaces();
  const [section, setSection] = useState<SavedSection>('favorites');
  const [savedPlaces, setSavedPlaces] = useState<SavedPlaceItem[]>([]);
  const [visitedIds, setVisitedIds] = useState<string[]>([]);
  const t = uiText[lang];

  useEffect(() => {
    const syncLocal = () => {
      setSavedPlaces(getSavedPlaces());
      setVisitedIds(getVisitedPlaceIds());
    };
    syncLocal();
    window.addEventListener(STORAGE_UPDATED_EVENT, syncLocal);
    return () => window.removeEventListener(STORAGE_UPDATED_EVENT, syncLocal);
  }, []);

  const handleRemoveSaved = (id: string, event: React.MouseEvent) => {
    event.stopPropagation();
    const updated = removeSavedPlace(id);
    setSavedPlaces(updated);
    if (user?.emailVerified) {
      void pushUserProgressToCloud(user.uid).catch((err) => console.warn(err));
    }
  };

  const handleRemoveVisited = (id: string, event: React.MouseEvent) => {
    event.stopPropagation();
    toggleVisitedPlace(id);
    setVisitedIds(getVisitedPlaceIds());
    if (user?.emailVerified) {
      void pushUserProgressToCloud(user.uid).catch((err) => console.warn(err));
    }
  };

  const visitedPlaces = allPlaces.filter((p) => visitedIds.includes(p.id));

  return (
    <div className="min-h-screen bg-[#FAF9F6] px-4 pt-5 pb-24 text-[#1C1917] sm:px-6">
      <div className="mx-auto max-w-4xl">
        {user?.emailVerified && (
          <div className="mb-4 flex items-center justify-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-white px-3 py-2 text-xs font-semibold text-[#1C1917] shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
            <Cloud size={14} className="text-[#F97316]" />
            <span>{t.cloudSyncedBadge}</span>
          </div>
        )}

        {/* Favorites / Visited Segmented Control */}
        <div className="mb-5 flex rounded-xl border border-[#E7E5E4] bg-white p-1 shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
          <button
            type="button"
            onClick={() => setSection('favorites')}
            className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              section === 'favorites'
                ? 'bg-[#1C1917] text-white'
                : 'text-[#57534E] hover:bg-[#F5F5F4]'
            }`}
          >
            <Bookmark size={14} className={section === 'favorites' ? 'text-[#F97316]' : 'text-[#78716C]'} />
            <span>
              {t.savedTabFavorites} ({savedPlaces.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSection('visited')}
            className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              section === 'visited'
                ? 'bg-[#1C1917] text-white'
                : 'text-[#57534E] hover:bg-[#F5F5F4]'
            }`}
          >
            <CheckCircle2
              size={14}
              className={section === 'visited' ? 'text-[#F97316]' : 'text-[#78716C]'}
            />
            <span className="tabular-nums">
              {t.savedTabVisited} ({visitedPlaces.length}/{allPlaces.length})
            </span>
          </button>
        </div>

        {section === 'favorites' &&
          (savedPlaces.length === 0 ? (
            <div className="flex min-h-[55vh] flex-col items-center justify-center rounded-2xl border border-[#E7E5E4] bg-white px-5 py-12 text-center shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
              <Bookmark size={52} className="text-[#78716C]" strokeWidth={1.5} />
              <h2 className="font-display mt-4 text-xl font-bold text-[#1C1917]">
                {t.savedEmptyTitle}
              </h2>
              <p className="mt-2 max-w-sm text-sm text-[#57534E]">{t.savedEmptySubtitle}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {savedPlaces.map((item) => {
                const matchedPlace = allPlaces.find((p) => p.id === item.id);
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
                    className="flex items-center rounded-2xl border border-[#E7E5E4] bg-white p-3 shadow-[0_8px_24px_rgba(28,25,23,0.06)] transition-all hover:border-[#FDBA74] cursor-pointer"
                  >
                    <img
                      src={item.thumbnail}
                      alt={displayName}
                      className="h-14 w-14 shrink-0 rounded-xl bg-[#F5F5F4] object-cover"
                    />
                    <div className="ml-3.5 min-w-0 flex-1">
                      <h3 className="font-display truncate text-base font-bold text-[#1C1917]">
                        {displayName}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleRemoveSaved(item.id, e)}
                      aria-label={`${t.removeAriaPrefix} ${displayName} ${t.removeAriaSuffix}`}
                      className="ml-2 flex h-10 w-10 items-center justify-center rounded-xl text-[#78716C] transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                );
              })}
            </div>
          ))}

        {section === 'visited' && (
          <>
            <VisitorPassport
              allPlaces={allPlaces}
              visitedIds={visitedIds}
              lang={lang}
              variant="full"
            />

            {visitedPlaces.length === 0 ? (
              <div className="flex min-h-[38vh] flex-col items-center justify-center rounded-2xl border border-[#E7E5E4] bg-white px-5 py-10 text-center shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
                <CheckCircle2 size={46} className="text-[#78716C]" strokeWidth={1.5} />
                <h2 className="font-display mt-3 text-lg font-bold text-[#1C1917]">
                  {t.visitedEmptyTitle}
                </h2>
                <p className="mt-1.5 max-w-sm text-sm text-[#57534E]">
                  {t.visitedEmptySubtitle}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                      className="flex items-center rounded-2xl border border-[#E7E5E4] bg-white p-3 shadow-[0_8px_24px_rgba(28,25,23,0.06)] transition-all hover:border-[#FDBA74] cursor-pointer"
                    >
                      <img
                        src={place.thumbnail}
                        alt={displayName}
                        className="h-14 w-14 shrink-0 rounded-xl bg-[#F5F5F4] object-cover"
                      />
                      <div className="ml-3.5 min-w-0 flex-1">
                        <h3 className="font-display truncate text-base font-bold text-[#1C1917]">
                          {displayName}
                        </h3>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C]">
                          <CheckCircle2 size={12} className="text-[#F97316]" />
                          {t.visitedBadge}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleRemoveVisited(place.id, e)}
                        aria-label={`${t.removeAriaPrefix} ${displayName}`}
                        className="ml-2 flex h-10 w-10 items-center justify-center rounded-xl text-[#78716C] transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
