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
    <div className="min-h-screen bg-[#161517] px-4 pt-5 pb-24 text-[#F7F6F2] sm:px-6">
      <div className="mx-auto max-w-4xl">
        {user?.emailVerified && (
          <div className="mb-4 flex items-center justify-center gap-1.5 rounded-xl border border-[#34313A] bg-[#1F1E22] px-3 py-2 text-xs font-semibold text-[#F7F6F2] shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
            <Cloud size={14} className="text-[#f3cf1f]" />
            <span>{t.cloudSyncedBadge}</span>
          </div>
        )}

        {/* Favorites / Visited Segmented Control */}
        <div className="mb-5 flex rounded-xl border border-[#34313A] bg-[#1F1E22] p-1 shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
          <button
            type="button"
            onClick={() => setSection('favorites')}
            className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              section === 'favorites'
                ? 'bg-[#f3cf1f] font-bold text-[#161517]'
                : 'text-[#C6C2CE] hover:bg-[#28262C]'
            }`}
          >
            <Bookmark size={14} className={section === 'favorites' ? 'text-[#161517]' : 'text-[#948F9E]'} />
            <span>
              {t.savedTabFavorites} ({savedPlaces.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSection('visited')}
            className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              section === 'visited'
                ? 'bg-[#f3cf1f] font-bold text-[#161517]'
                : 'text-[#C6C2CE] hover:bg-[#28262C]'
            }`}
          >
            <CheckCircle2
              size={14}
              className={section === 'visited' ? 'text-[#161517]' : 'text-[#948F9E]'}
            />
            <span className="tabular-nums">
              {t.savedTabVisited} ({visitedPlaces.length}/{allPlaces.length})
            </span>
          </button>
        </div>

        {section === 'favorites' &&
          (savedPlaces.length === 0 ? (
            <div className="flex min-h-[55vh] flex-col items-center justify-center rounded-2xl border border-[#34313A] bg-[#1F1E22] px-5 py-12 text-center shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
              <Bookmark size={52} className="text-[#948F9E]" strokeWidth={1.5} />
              <h2 className="font-display mt-4 text-xl font-bold text-[#F7F6F2]">
                {t.savedEmptyTitle}
              </h2>
              <p className="mt-2 max-w-sm text-sm text-[#C6C2CE]">{t.savedEmptySubtitle}</p>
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
                    className="flex items-center rounded-2xl border border-[#34313A] bg-[#1F1E22] p-3 shadow-[0_10px_28px_rgba(0,0,0,0.35)] transition-all hover:border-[#f3cf1f]/60 cursor-pointer"
                  >
                    <img
                      src={item.thumbnail}
                      alt={displayName}
                      className="h-14 w-14 shrink-0 rounded-xl bg-[#28262C] object-cover"
                    />
                    <div className="ml-3.5 min-w-0 flex-1">
                      <h3 className="font-display truncate text-base font-bold text-[#F7F6F2]">
                        {displayName}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleRemoveSaved(item.id, e)}
                      aria-label={`${t.removeAriaPrefix} ${displayName} ${t.removeAriaSuffix}`}
                      className="ml-2 flex h-10 w-10 items-center justify-center rounded-xl text-[#948F9E] transition-colors hover:bg-red-950/60 hover:text-red-400 cursor-pointer"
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
              <div className="flex min-h-[38vh] flex-col items-center justify-center rounded-2xl border border-[#34313A] bg-[#1F1E22] px-5 py-10 text-center shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
                <CheckCircle2 size={46} className="text-[#948F9E]" strokeWidth={1.5} />
                <h2 className="font-display mt-3 text-lg font-bold text-[#F7F6F2]">
                  {t.visitedEmptyTitle}
                </h2>
                <p className="mt-1.5 max-w-sm text-sm text-[#C6C2CE]">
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
                      className="flex items-center rounded-2xl border border-[#34313A] bg-[#1F1E22] p-3 shadow-[0_10px_28px_rgba(0,0,0,0.35)] transition-all hover:border-[#f3cf1f]/60 cursor-pointer"
                    >
                      <img
                        src={place.thumbnail}
                        alt={displayName}
                        className="h-14 w-14 shrink-0 rounded-xl bg-[#28262C] object-cover"
                      />
                      <div className="ml-3.5 min-w-0 flex-1">
                        <h3 className="font-display truncate text-base font-bold text-[#F7F6F2]">
                          {displayName}
                        </h3>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#f3cf1f]">
                          <CheckCircle2 size={12} className="text-[#f3cf1f]" />
                          {t.visitedBadge}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleRemoveVisited(place.id, e)}
                        aria-label={`${t.removeAriaPrefix} ${displayName}`}
                        className="ml-2 flex h-10 w-10 items-center justify-center rounded-xl text-[#948F9E] transition-colors hover:bg-red-950/60 hover:text-red-400 cursor-pointer"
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
