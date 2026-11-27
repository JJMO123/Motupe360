import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Language } from '../i18n/translations';

export type VisitScreen =
  | 'welcome'
  | 'explore'
  | 'map'
  | 'about'
  | 'gallery'
  | 'community'
  | 'businesses'
  | 'place360';

const VISITOR_ID_KEY = 'motupe360_visitor_id';
const PROFILE_SYNC_SESSION_KEY = 'motupe360_profile_synced';
const trackedSessionViews = new Set<string>();
const inFlightProfileSync = new Map<string, Promise<void>>();

export function getOrCreateVisitorId(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) {
      return existing;
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
        : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const nextId = `vis_${randomPart}`.slice(0, 64);
    window.localStorage.setItem(VISITOR_ID_KEY, nextId);
    return nextId;
  } catch {
    return `vis_${Date.now()}`;
  }
}

export function detectDeviceType(): 'mobile' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  const isMobileUA = /android|iphone|ipad|ipod|mobile|opera mini|iemobile/i.test(ua);
  const isNarrow = typeof window !== 'undefined' && window.innerWidth < 768;
  return isMobileUA || isNarrow ? 'mobile' : 'desktop';
}

function getSafeReferrer(): string {
  try {
    if (!document.referrer) return 'direct';
    const url = new URL(document.referrer);
    if (url.origin === window.location.origin) return 'internal';
    return url.hostname.slice(0, 180) || 'external';
  } catch {
    return 'direct';
  }
}

export async function syncAuthenticatedUserProfile(
  user: User,
  lang: Language,
  lastPlaceId = ''
): Promise<void> {
  if (!user.emailVerified || !user.email) return;

  const existingPromise = inFlightProfileSync.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const runSync = async () => {
    const userPath = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);
    const deviceType = detectDeviceType();

    let snap;
    try {
      snap = await getDoc(userRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }

    const alreadySyncedThisSession =
      window.sessionStorage.getItem(PROFILE_SYNC_SESSION_KEY) === user.uid;

    if (!snap.exists()) {
      try {
        await setDoc(userRef, {
          uid: user.uid,
          displayName: (user.displayName || user.email!.split('@')[0] || 'Visitante').slice(0, 100),
          email: user.email!.slice(0, 150),
          photoURL: (user.photoURL || '').slice(0, 500),
          role: 'visitor',
          visitCount: 1,
          lastPlaceId: lastPlaceId.slice(0, 80),
          deviceType,
          lang,
          createdAt: serverTimestamp(),
          lastSeenAt: serverTimestamp(),
        });
        window.sessionStorage.setItem(PROFILE_SYNC_SESSION_KEY, user.uid);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, userPath);
      }
    } else {
      const currentCount =
        typeof snap.data()?.visitCount === 'number' ? snap.data().visitCount : 1;
      const nextCount = alreadySyncedThisSession ? currentCount : currentCount + 1;
      try {
        await updateDoc(userRef, {
          displayName: (user.displayName || user.email!.split('@')[0] || 'Visitante').slice(0, 100),
          email: user.email!.slice(0, 150),
          photoURL: (user.photoURL || '').slice(0, 500),
          visitCount: nextCount,
          lastPlaceId: (lastPlaceId || snap.data()?.lastPlaceId || '').slice(0, 80),
          deviceType,
          lang,
          lastSeenAt: serverTimestamp(),
        });
        window.sessionStorage.setItem(PROFILE_SYNC_SESSION_KEY, user.uid);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, userPath);
      }
    }
  };

  const promise = runSync().finally(() => {
    inFlightProfileSync.delete(user.uid);
  });
  inFlightProfileSync.set(user.uid, promise);
  return promise;
}

export async function trackVisit(params: {
  screen: VisitScreen;
  placeId?: string;
  lang: Language;
  user: User | null;
}): Promise<void> {
  const { screen, placeId = '', lang, user } = params;
  const dedupKey = `${user?.uid || 'anon'}:${screen}:${placeId}`;
  if (trackedSessionViews.has(dedupKey)) return;
  trackedSessionViews.add(dedupKey);

  const visitorId = getOrCreateVisitorId();
  const visitId = `vt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const deviceType = detectDeviceType();
  const visitorName =
    user && user.emailVerified
      ? (user.displayName || user.email?.split('@')[0] || 'Usuario').slice(0, 100)
      : 'Visitante';

  try {
    await setDoc(doc(db, 'visits', visitId), {
      visitorId,
      uid: user?.uid || '',
      visitorName,
      screen,
      placeId: placeId.slice(0, 80),
      deviceType,
      lang,
      referrer: getSafeReferrer(),
      createdAt: serverTimestamp(),
    });

    if (user && user.emailVerified && placeId) {
      await syncAuthenticatedUserProfile(user, lang, placeId);
    }
  } catch (error) {
    console.warn('Visit tracking skipped:', error);
  }
}
