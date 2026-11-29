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
    <div className="min-h-screen bg-[#f6f7f9] px-4 pt-5 pb-24 text-[#111318] transition-colors sm:px-6 dark:bg-[#0b0d11] dark:text-[#f3f4f6]">
      <div className="mx-auto max-w-4xl">
        {user?.emailVerified && (
          <div className="mb-4 flex items-center justify-center gap-1.5 rounded-xl border border-[#0d9488]/30 bg-[#f0fdfa] px-3 py-2 text-xs font-semibold text-[#0f766e] dark:border-[#2dd4bf]/25 dark:bg-[#0d9488]/15 dark:text-[#2dd4bf]">
            <Cloud size={14} />
            <span>{t.cloudSyncedBadge}</span>
          </div>
        )}

        {/* Favorites / Visited Segmented Control */}
        <div className="mb-5 flex rounded-xl border border-[#e4e7ec] bg-white p-1 dark:border-[#242a36] dark:bg-[#141820]">
          <button
            type="button"
            onClick={() => setSection('favorites')}
            className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              section === 'favorites'
                ? 'bg-[#111318] text-white dark:bg-[#ef8606]'
                : 'text-[#4b5563] hover:bg-[#f3f4f6] dark:text-[#9ca3af] dark:hover:bg-[#1e2430]'
            }`}
          >
            <Bookmark size={14} className={section === 'favorites' ? 'text-[#ef8606] dark:text-white' : ''} />
            <span>
              {t.savedTabFavorites} ({savedPlaces.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSection('visited')}
            className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              section === 'visited'
                ? 'bg-[#111318] text-white dark:bg-[#0d9488]'
                : 'text-[#4b5563] hover:bg-[#f3f4f6] dark:text-[#9ca3af] dark:hover:bg-[#1e2430]'
            }`}
          >
            <CheckCircle2
              size={14}
              className={section === 'visited' ? 'text-[#2dd4bf] dark:text-white' : ''}
            />
            <span className="tabular-nums">
              {t.savedTabVisited} ({visitedPlaces.length}/{allPlaces.length})
            </span>
          </button>
        </div>

        {section === 'favorites' &&
          (savedPlaces.length === 0 ? (
            <div className="flex min-h-[55vh] flex-col items-center justify-center rounded-2xl border border-[#e4e7ec] bg-white px-5 py-12 text-center dark:border-[#242a36] dark:bg-[#141820]">
              <Bookmark size={52} className="text-[#9ca3af] dark:text-[#4b5563]" strokeWidth={1.5} />
              <h2 className="font-display mt-4 text-xl font-semibold text-[#111318] dark:text-white">
                {t.savedEmptyTitle}
              </h2>
              <p className="mt-2 max-w-sm text-sm text-[#4b5563] dark:text-[#cbd5e1]">{t.savedEmptySubtitle}</p>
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
                    className="flex items-center rounded-2xl border border-[#e4e7ec] bg-white p-3 transition-colors hover:bg-[#f9fafb] dark:border-[#242a36] dark:bg-[#141820] dark:hover:bg-[#1b202b] cursor-pointer"
                  >
                    <img
                      src={item.thumbnail}
                      alt={displayName}
                      className="h-14 w-14 shrink-0 rounded-xl bg-[#eef0f4] object-cover dark:bg-[#1e2430]"
                    />
                    <div className="ml-3.5 min-w-0 flex-1">
                      <h3 className="font-display truncate text-base font-semibold text-[#111318] dark:text-white">
                        {displayName}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleRemoveSaved(item.id, e)}
                      aria-label={`${t.removeAriaPrefix} ${displayName} ${t.removeAriaSuffix}`}
                      className="ml-2 flex h-10 w-10 items-center justify-center rounded-xl text-[#c44444] transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 cursor-pointer"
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
              <div className="flex min-h-[38vh] flex-col items-center justify-center rounded-2xl border border-[#e4e7ec] bg-white px-5 py-10 text-center dark:border-[#242a36] dark:bg-[#141820]">
                <CheckCircle2 size={46} className="text-[#9ca3af] dark:text-[#4b5563]" strokeWidth={1.5} />
                <h2 className="font-display mt-3 text-lg font-semibold text-[#111318] dark:text-white">
                  {t.visitedEmptyTitle}
                </h2>
                <p className="mt-1.5 max-w-sm text-sm text-[#4b5563] dark:text-[#cbd5e1]">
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
                      className="flex items-center rounded-2xl border border-[#e4e7ec] bg-white p-3 transition-colors hover:bg-[#f9fafb] dark:border-[#242a36] dark:bg-[#141820] dark:hover:bg-[#1b202b] cursor-pointer"
                    >
                      <img
                        src={place.thumbnail}
                        alt={displayName}
                        className="h-14 w-14 shrink-0 rounded-xl bg-[#eef0f4] object-cover dark:bg-[#1e2430]"
                      />
                      <div className="ml-3.5 min-w-0 flex-1">
                        <h3 className="font-display truncate text-base font-semibold text-[#111318] dark:text-white">
                          {displayName}
                        </h3>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0d9488] dark:text-[#2dd4bf]">
                          <CheckCircle2 size={12} />
                          {t.visitedBadge}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleRemoveVisited(place.id, e)}
                        aria-label={`${t.removeAriaPrefix} ${displayName}`}
                        className="ml-2 flex h-10 w-10 items-center justify-center rounded-xl text-[#6b7280] transition-colors hover:bg-[#f3f4f6] dark:text-[#9ca3af] dark:hover:bg-[#1e2430] cursor-pointer"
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
