import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Star } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Language, uiText } from '../i18n/translations';
import { invalidatePlaceSummaryCache } from '../utils/cloudSync';

type PlaceRatingCardProps = {
  placeId: string;
  lang: Language;
  onToast: (msg: string) => void;
};

export const PlaceRatingCard: React.FC<PlaceRatingCardProps> = ({
  placeId,
  lang,
  onToast,
}) => {
  const { user, signInWithGoogle } = useAuth();
  const [average, setAverage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [userStars, setUserStars] = useState(0);
  const [hoverStars, setHoverStars] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const t = uiText[lang];

  useEffect(() => {
    const q = query(collection(db, 'ratings'), where('placeId', '==', placeId));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        let sum = 0;
        let count = 0;
        let mine = 0;

        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const stars = typeof data.stars === 'number' ? data.stars : 0;
          if (stars >= 1 && stars <= 5) {
            sum += stars;
            count += 1;
            if (user && data.uid === user.uid) {
              mine = stars;
            }
          }
        });

        setTotalCount(count);
        setAverage(count > 0 ? Math.round((sum / count) * 10) / 10 : 0);
        setUserStars(mine);
      },
      (error) => {
        if (navigator.onLine) {
          handleFirestoreError(error, OperationType.LIST, `ratings?placeId=${placeId}`);
        }
      }
    );

    return () => unsubscribe();
  }, [placeId, user]);

  const handleSelectStars = async (stars: number) => {
    if (submitting) return;
    let activeUser = user;
    if (!activeUser) {
      activeUser = await signInWithGoogle();
      if (!activeUser) return;
    }
    if (!activeUser.emailVerified) return;

    setSubmitting(true);
    const ratingId = `${placeId}_${activeUser.uid}`;
    const path = `ratings/${ratingId}`;
    const ref = doc(db, 'ratings', ratingId);

    try {
      const existingSnap = await getDoc(ref);
      if (!existingSnap.exists()) {
        await setDoc(ref, {
          placeId,
          uid: activeUser.uid,
          stars,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          stars,
          updatedAt: serverTimestamp(),
        });
      }
      setUserStars(stars);
      invalidatePlaceSummaryCache();
      onToast(t.toastRatingSaved);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      setSubmitting(false);
    }
  };

  const activeDisplayStars = hoverStars || userStars;

  return (
    <div className="mb-6 rounded-2xl border border-[#E2DFE7] bg-white p-4 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
            {t.ratingTitle}
          </h3>
          {totalCount > 0 ? (
            <p className="mt-0.5 text-xs text-[#4A4752] dark:text-[#C6C2CE] tabular-nums">
              <span className="font-extrabold text-[#9E7B00] dark:text-[#f3cf1f]">
                {average.toFixed(1)} <span>★</span>
              </span>{' '}
              ({totalCount}{' '}
              {totalCount === 1 ? t.ratingCountSingular : t.ratingCountPlural})
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-[#6F6A7A] dark:text-[#948F9E]">
              {t.ratingNoRatings}
            </p>
          )}
        </div>

        <div className="flex flex-col items-end">
          <div className="flex items-center gap-1" role="group" aria-label={t.ratingTitle}>
            {[1, 2, 3, 4, 5].map((starValue) => {
              const filled = starValue <= activeDisplayStars;
              return (
                <button
                  key={starValue}
                  type="button"
                  disabled={submitting}
                  onMouseEnter={() => setHoverStars(starValue)}
                  onMouseLeave={() => setHoverStars(0)}
                  onClick={() => void handleSelectStars(starValue)}
                  aria-label={`${starValue} / 5`}
                  className="rounded-md p-1 transition-transform hover:scale-110 disabled:opacity-60 cursor-pointer"
                >
                  <Star
                    size={22}
                    className={
                      filled
                        ? 'text-[#C69300] fill-[#f3cf1f] dark:text-[#f3cf1f]'
                        : 'text-[#948F9E] fill-none'
                    }
                  />
                </button>
              );
            })}
          </div>
          <span className="mt-0.5 text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
            {user
              ? userStars > 0
                ? `${t.ratingYourVote}: ${userStars}/5`
                : t.ratingYourVote
              : t.ratingPromptSignIn}
          </span>
        </div>
      </div>
    </div>
  );
};
