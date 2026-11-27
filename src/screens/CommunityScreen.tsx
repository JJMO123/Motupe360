import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  CloudOff,
  Compass,
  ImagePlus,
  MapPin,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PanoramicCameraModal } from '../components/PanoramicCameraModal';
import { PanoramaModal, PanoramaModalItem } from '../components/PanoramaModal';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { Language, uiText } from '../i18n/translations';
import {
  compressImageFileToDataUrl,
  ProcessedPanorama,
} from '../utils/imageStitcher';
import { moderateComment } from '../utils/moderation';
import {
  enqueueCommunitySubmission,
  listQueuedCommunitySubmissions,
  loadCommunityPhotosCache,
  QueuedCommunitySubmission,
  removeQueuedCommunitySubmission,
  saveCommunityPhotosCache,
} from '../utils/offlineCache';

export type CommunityCategory = 'nature' | 'culture' | 'religious' | 'viewpoint';

export type CommunityPhotoRecord = {
  id: string;
  title: string;
  description: string;
  locationName: string;
  category: CommunityCategory;
  imageDataUrl: string;
  is360: boolean;
  authorUid: string;
  authorName: string;
  authorPhoto: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason: string;
  createdAtMs: number;
};

type CommunityScreenProps = {
  lang: Language;
};

function mapCommunityDoc(docSnap: {
  id: string;
  data: () => Record<string, unknown>;
}): CommunityPhotoRecord {
  const data = docSnap.data();
  const ts = data.createdAt as Timestamp | undefined;
  const rawCategory = String(data.category ?? 'nature');
  const category: CommunityCategory =
    rawCategory === 'culture' ||
    rawCategory === 'religious' ||
    rawCategory === 'viewpoint'
      ? rawCategory
      : 'nature';
  const rawStatus = String(data.status ?? 'pending');
  const status: CommunityPhotoRecord['status'] =
    rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';

  return {
    id: docSnap.id,
    title: String(data.title ?? ''),
    description: String(data.description ?? ''),
    locationName: String(data.locationName ?? ''),
    category,
    imageDataUrl: String(data.imageDataUrl ?? ''),
    is360: Boolean(data.is360),
    authorUid: String(data.authorUid ?? ''),
    authorName: String(data.authorName ?? 'Visitante'),
    authorPhoto: String(data.authorPhoto ?? ''),
    status,
    rejectionReason: String(data.rejectionReason ?? ''),
    createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
  };
}

function formatDate(ms: number, lang: Language): string {
  if (!ms) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'es-PE', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export const CommunityScreen: React.FC<CommunityScreenProps> = ({ lang }) => {
  const { user, isAdmin, authReady, isSigningIn, authError, signInWithGoogle } = useAuth();
  const isOnline = useOnlineStatus();
  const t = uiText[lang];

  const [approvedPhotos, setApprovedPhotos] = useState<CommunityPhotoRecord[]>([]);
  const [mySubmissions, setMySubmissions] = useState<CommunityPhotoRecord[]>([]);
  const [queuedSubmissions, setQueuedSubmissions] = useState<QueuedCommunitySubmission[]>(
    []
  );
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'all' | CommunityCategory>('all');
  const [viewerItem, setViewerItem] = useState<PanoramaModalItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [showComposer, setShowComposer] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [capturedMedia, setCapturedMedia] = useState<ProcessedPanorama | null>(null);
  const [title, setTitle] = useState('');
  const [locationName, setLocationName] = useState('');
  const [category, setCategory] = useState<CommunityCategory>('viewpoint');
  const [description, setDescription] = useState('');
  const [confirmedTouristOnly, setConfirmedTouristOnly] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingFeed(true);

    void loadCommunityPhotosCache().then((cached) => {
      if (active && cached.length > 0) {
        setApprovedPhotos((prev) => (prev.length > 0 ? prev : cached));
        setLoadingFeed(false);
      }
    });

    const q = query(
      collection(db, 'community_photos'),
      where('status', '==', 'approved')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => mapCommunityDoc({ id: d.id, data: () => d.data() }))
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setApprovedPhotos(items);
        setLoadingFeed(false);
        void saveCommunityPhotosCache(items);
      },
      (error) => {
        setLoadingFeed(false);
        if (navigator.onLine) {
          handleFirestoreError(error, OperationType.LIST, 'community_photos?status=approved');
        }
      }
    );
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setMySubmissions([]);
      setQueuedSubmissions([]);
      return;
    }

    void listQueuedCommunitySubmissions(user.uid).then(setQueuedSubmissions);

    const q = query(
      collection(db, 'community_photos'),
      where('authorUid', '==', user.uid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => mapCommunityDoc({ id: d.id, data: () => d.data() }))
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setMySubmissions(items);
      },
      (error) => {
        if (navigator.onLine) {
          handleFirestoreError(
            error,
            OperationType.LIST,
            `community_photos?authorUid=${user.uid}`
          );
        }
      }
    );
    return () => unsub();
  }, [authReady, user]);

  // Auto-flush queued offline submissions when connection returns
  useEffect(() => {
    if (!isOnline || !authReady || !user || !user.emailVerified) return;
    if (queuedSubmissions.length === 0) return;

    let cancelled = false;
    const syncQueue = async () => {
      let uploadedAny = false;
      for (const item of queuedSubmissions) {
        if (cancelled) break;
        try {
          await setDoc(doc(db, 'community_photos', item.id), {
            title: item.title,
            description: item.description,
            locationName: item.locationName,
            category: item.category,
            imageDataUrl: item.imageDataUrl,
            is360: item.is360,
            authorUid: user.uid,
            authorName: item.authorName,
            authorPhoto: item.authorPhoto,
            status: 'approved',
            rejectionReason: '',
            createdAt: serverTimestamp(),
            reviewedAt: serverTimestamp(),
          });
          await removeQueuedCommunitySubmission(item.id);
          uploadedAny = true;
        } catch {
          // keep in queue if network drops again
        }
      }
      if (!cancelled && uploadedAny) {
        const remaining = await listQueuedCommunitySubmissions(user.uid);
        setQueuedSubmissions(remaining);
        setToastMsg(t.communityToastQueueSynced);
      }
    };

    void syncQueue();
    return () => {
      cancelled = true;
    };
  }, [isOnline, authReady, user, queuedSubmissions, t.communityToastQueueSynced]);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = window.setTimeout(() => setToastMsg(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMsg]);

  const categoryLabels: Record<CommunityCategory, string> = useMemo(
    () => ({
      nature: t.communityCatNature,
      culture: t.communityCatCulture,
      religious: t.communityCatReligious,
      viewpoint: t.communityCatViewpoint,
    }),
    [t]
  );

  const filteredPhotos = useMemo(() => {
    if (categoryFilter === 'all') return approvedPhotos;
    return approvedPhotos.filter((item) => item.category === categoryFilter);
  }, [approvedPhotos, categoryFilter]);

  const pendingOrRejectedMine = useMemo(
    () => mySubmissions.filter((item) => item.status !== 'approved'),
    [mySubmissions]
  );

  const handleOpenCamera = async () => {
    if (!user) {
      const signed = await signInWithGoogle();
      if (!signed) return;
    }
    setShowComposer(true);
    setShowCameraModal(true);
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const processed = await compressImageFileToDataUrl(file);
      setCapturedMedia(processed);
      setShowComposer(true);
      setFormError(null);
    } catch {
      setFormError(t.communityErrorPhoto);
    }
  };

  const handleTriggerUpload = async () => {
    if (!user) {
      const signed = await signInWithGoogle();
      if (!signed) return;
    }
    fileInputRef.current?.click();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) return;

    if (!capturedMedia) {
      setFormError(t.communityErrorPhoto);
      return;
    }
    const cleanTitle = title.trim();
    const cleanLocation = locationName.trim();
    const cleanDesc = description.trim();

    if (cleanTitle.length < 3) {
      setFormError(t.communityPlaceTitleLabel);
      return;
    }
    if (cleanLocation.length < 2) {
      setFormError(t.communityLocationLabel);
      return;
    }
    const modTitle = moderateComment(cleanTitle, lang);
    if (!modTitle.allowed) {
      setFormError(modTitle.message);
      return;
    }
    const modDesc = moderateComment(cleanDesc, lang);
    if (!modDesc.allowed) {
      setFormError(modDesc.message);
      return;
    }
    if (cleanDesc.length < 3) {
      setFormError(
        lang === 'en'
          ? 'Please write at least 3 characters in your caption.'
          : 'Escribe al menos 3 caracteres en tu comentario o descripción.'
      );
      return;
    }
    if (!confirmedTouristOnly) {
      setFormError(t.communityErrorConfirm);
      return;
    }

    setFormError(null);
    setIsSubmitting(true);
    const photoId = `cp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const payload: QueuedCommunitySubmission = {
      id: photoId,
      title: cleanTitle.slice(0, 90),
      description: modDesc.cleanText.slice(0, 500),
      locationName: cleanLocation.slice(0, 120),
      category,
      imageDataUrl: capturedMedia.dataUrl,
      is360: capturedMedia.is360,
      authorUid: user.uid,
      authorName: (user.displayName || user.email?.split('@')[0] || 'Visitante').slice(
        0,
        100
      ),
      authorPhoto: (user.photoURL || '').slice(0, 500),
      createdAtMs: Date.now(),
    };

    const resetComposer = () => {
      setCapturedMedia(null);
      setTitle('');
      setLocationName('');
      setDescription('');
      setConfirmedTouristOnly(false);
      setShowComposer(false);
    };

    if (!navigator.onLine) {
      try {
        await enqueueCommunitySubmission(payload);
        setQueuedSubmissions(await listQueuedCommunitySubmissions(user.uid));
        resetComposer();
        setToastMsg(t.communityToastQueued);
      } catch {
        setFormError(t.communityErrorPhoto);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    try {
      await setDoc(doc(db, 'community_photos', photoId), {
        title: payload.title,
        description: payload.description,
        locationName: payload.locationName,
        category: payload.category,
        imageDataUrl: payload.imageDataUrl,
        is360: payload.is360,
        authorUid: payload.authorUid,
        authorName: payload.authorName,
        authorPhoto: payload.authorPhoto,
        status: 'approved',
        rejectionReason: '',
        createdAt: serverTimestamp(),
        reviewedAt: serverTimestamp(),
      });

      resetComposer();
      setToastMsg(t.communityToastSubmitted);
    } catch (error) {
      if (!navigator.onLine) {
        await enqueueCommunitySubmission(payload);
        setQueuedSubmissions(await listQueuedCommunitySubmissions(user.uid));
        resetComposer();
        setToastMsg(t.communityToastQueued);
      } else {
        handleFirestoreError(error, OperationType.CREATE, `community_photos/${photoId}`);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteSubmission = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'community_photos', id));
      setToastMsg(t.communityToastDeleted);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `community_photos/${id}`);
    }
  };

  const handleDeleteQueued = async (id: string) => {
    await removeQueuedCommunitySubmission(id);
    if (user) {
      setQueuedSubmissions(await listQueuedCommunitySubmissions(user.uid));
    }
    setToastMsg(t.communityToastDeleted);
  };

  return (
    <div className="min-h-screen bg-[#faf9f8] px-4 pt-3 pb-24">
      <div className="mx-auto max-w-4xl">
        {/* Header */}
        <header className="mb-4">
          <h1 className="text-2xl font-extrabold text-[#231a0f]">{t.communityTitle}</h1>
          <p className="mt-1 text-sm text-[#666666]">{t.communitySubtitle}</p>
        </header>

        {/* Tourist-only rule notice */}
        <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/75 p-3.5 text-xs leading-relaxed text-[#5c3d15]">
          <ShieldAlert size={17} className="mt-0.5 shrink-0 text-[#ef8606]" />
          <span>{t.communityRuleBanner}</span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleFilePicked(e)}
          className="hidden"
        />

        {/* Action / Sign-In Panel */}
        {!user ? (
          <div className="mb-6 rounded-2xl border border-[#ece8e1] bg-white p-5 shadow-xs">
            <h2 className="text-base font-bold text-[#231a0f]">
              {t.communitySignInCardTitle}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#666666]">
              {t.communitySignInCardDesc}
            </p>
            {authError && (
              <p className="mt-2 text-xs font-semibold text-red-600">{authError}</p>
            )}
            <button
              type="button"
              disabled={isSigningIn}
              onClick={() => void signInWithGoogle()}
              className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#ef8606] px-5 text-sm font-bold text-white transition-colors hover:bg-[#d97704] disabled:opacity-60 cursor-pointer sm:w-auto"
            >
              <Camera size={17} />
              <span>{isSigningIn ? t.signingIn : t.communitySignInBtn}</span>
            </button>
          </div>
        ) : (
          <div className="mb-6 rounded-2xl border border-[#ece8e1] bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Usuario'}
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#ef8606] text-xs font-bold text-white">
                    {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#231a0f]">
                    {user.displayName || user.email}
                  </p>
                  <p className="text-[11px] text-[#777777]">{t.communityFormTitle}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleOpenCamera()}
                  className="flex min-h-[44px] items-center gap-2 rounded-full bg-[#ef8606] px-4 text-xs font-bold text-white transition-colors hover:bg-[#d97704] cursor-pointer"
                >
                  <Camera size={16} />
                  <span>{t.communityOpenCamera}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleTriggerUpload()}
                  className="flex min-h-[44px] items-center gap-2 rounded-full border border-[#e2ddd5] bg-[#faf9f8] px-4 text-xs font-bold text-[#231a0f] transition-colors hover:bg-neutral-100 cursor-pointer"
                >
                  <ImagePlus size={16} className="text-[#ef8606]" />
                  <span>{t.communityUploadPhoto}</span>
                </button>
              </div>
            </div>

            {showComposer && (
              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="mt-4 space-y-3 border-t border-[#f0ece6] pt-4"
              >
                {capturedMedia && (
                  <div className="relative overflow-hidden rounded-xl bg-black">
                    <img
                      src={capturedMedia.dataUrl}
                      alt={title || t.cameraPreviewTitle}
                      className="h-52 w-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => setCapturedMedia(null)}
                      aria-label={t.closeLabel}
                      className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#231a0f]">
                      {t.communityPlaceTitleLabel}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={90}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={t.communityPlaceTitlePlaceholder}
                      className="w-full rounded-xl border border-[#e2ddd5] bg-[#faf9f8] px-3 py-2.5 text-sm text-[#1d1d1d] focus:border-[#ef8606] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#231a0f]">
                      {t.communityLocationLabel}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={locationName}
                      onChange={(e) => setLocationName(e.target.value)}
                      placeholder={t.communityLocationPlaceholder}
                      className="w-full rounded-xl border border-[#e2ddd5] bg-[#faf9f8] px-3 py-2.5 text-sm text-[#1d1d1d] focus:border-[#ef8606] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#231a0f]">
                    {t.communityCategoryLabel}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {(
                      ['viewpoint', 'nature', 'culture', 'religious'] as CommunityCategory[]
                    ).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                          category === cat
                            ? 'bg-[#ef8606] text-white'
                            : 'border border-[#e2ddd5] bg-[#faf9f8] text-[#555555] hover:bg-neutral-100'
                        }`}
                      >
                        {categoryLabels[cat]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#231a0f]">
                    {t.communityDescriptionLabel}
                  </label>
                  <textarea
                    required
                    maxLength={500}
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t.communityDescriptionPlaceholder}
                    className="w-full resize-y rounded-xl border border-[#e2ddd5] bg-[#faf9f8] p-3 text-sm text-[#1d1d1d] focus:border-[#ef8606] focus:bg-white focus:outline-none"
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[#333333]">
                  <input
                    type="checkbox"
                    checked={confirmedTouristOnly}
                    onChange={(e) => setConfirmedTouristOnly(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#ef8606]"
                  />
                  <span>{t.communityConfirmTourist}</span>
                </label>

                {formError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
                  >
                    <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowComposer(false);
                      setFormError(null);
                    }}
                    className="min-h-[44px] rounded-full border border-[#e2ddd5] px-4 text-xs font-bold text-[#555555] hover:bg-neutral-100 cursor-pointer"
                  >
                    {t.adminCancelEdit}
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex min-h-[44px] items-center gap-2 rounded-full bg-[#ef8606] px-5 text-xs font-bold text-white hover:bg-[#d97704] disabled:opacity-55 cursor-pointer"
                  >
                    <Send size={15} />
                    <span>{isSubmitting ? t.communitySubmitting : t.communitySubmitBtn}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* User's own queued/pending/rejected submissions */}
        {(queuedSubmissions.length > 0 || pendingOrRejectedMine.length > 0) && (
          <section className="mb-6">
            <h2 className="mb-2.5 text-sm font-bold text-[#231a0f]">
              {t.communityMySubmissions}
            </h2>
            <div className="space-y-2.5">
              {queuedSubmissions.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={item.imageDataUrl}
                      alt={item.title}
                      className="h-14 w-20 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#231a0f]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                        <CloudOff size={12} />
                        <span>{t.communityQueuedOffline}</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteQueued(item.id)}
                    aria-label={t.deleteComment}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#888888] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}

              {pendingOrRejectedMine.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#ece8e1] bg-white p-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={item.imageDataUrl}
                      alt={item.title}
                      className="h-14 w-20 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#231a0f]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold">
                        {item.status === 'pending' ? (
                          <span className="inline-flex items-center gap-1 text-amber-700">
                            <Clock size={12} /> {t.communityStatusPending}
                          </span>
                        ) : (
                          <span className="text-red-600">
                            {t.communityStatusRejected}
                            {item.rejectionReason ? `: ${item.rejectionReason}` : ''}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteSubmission(item.id)}
                    aria-label={t.deleteComment}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#888888] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Category Filter Tabs */}
        <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
          {(
            ['all', 'viewpoint', 'nature', 'culture', 'religious'] as const
          ).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[40px] shrink-0 rounded-lg px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[#ef8606] text-white'
                  : 'border border-[#e6e2dc] bg-white text-[#555555] hover:bg-neutral-50'
              }`}
            >
              {cat === 'all' ? t.communityCatAll : categoryLabels[cat]}
            </button>
          ))}
        </div>

        {/* Approved Community Gallery */}
        {loadingFeed ? (
          <div className="rounded-2xl bg-white p-8 text-center text-sm text-[#777777] shadow-xs">
            {t.loading360}
          </div>
        ) : filteredPhotos.length === 0 ? (
          <div className="rounded-2xl bg-white p-8 text-center text-sm text-[#666666] shadow-xs">
            {t.communityEmpty}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredPhotos.map((item) => {
              const canDelete = Boolean(isAdmin || (user && user.uid === item.authorUid));
              const isConfirmingDelete = confirmDeleteId === item.id;
              return (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-2xl bg-white shadow-[0_4px_12px_rgba(0,0,0,0.07)]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setViewerItem({
                        title: item.title,
                        subtitle: `${item.locationName} · ${categoryLabels[item.category]}`,
                        description: item.description,
                        imageUrl: item.imageDataUrl,
                        authorName: item.authorName,
                        authorPhoto: item.authorPhoto,
                        is360: item.is360,
                      })
                    }
                    className="group relative block w-full text-left cursor-pointer"
                  >
                    <img
                      src={item.imageDataUrl}
                      alt={item.title}
                      className="h-56 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3.5 py-2.5 text-white">
                      <span className="flex items-center gap-1.5 text-xs font-bold">
                        {item.is360 ? (
                          <Compass size={14} className="text-[#ef8606]" />
                        ) : (
                          <Camera size={14} className="text-[#ef8606]" />
                        )}
                        {item.is360 ? t.communityOpen360Real : t.communityOpen360}
                      </span>
                      {item.is360 && (
                        <span className="rounded-md bg-black/50 px-1.5 py-0.5 text-[10px] font-bold text-white/90">
                          360°
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#777777]">
                      <span className="font-semibold text-[#ef8606]">
                        {categoryLabels[item.category]}
                      </span>
                      <span className="flex items-center gap-1 truncate">
                        <MapPin size={12} className="shrink-0" />
                        {item.locationName}
                      </span>
                    </div>

                    <h2 className="mt-1 text-base font-bold text-[#231a0f]">{item.title}</h2>
                    <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-[#555555]">
                      {item.description}
                    </p>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#f2efe9] pt-2.5 text-xs text-[#666666]">
                      <div className="flex min-w-0 items-center gap-2">
                        {item.authorPhoto ? (
                          <img
                            src={item.authorPhoto}
                            alt={item.authorName}
                            referrerPolicy="no-referrer"
                            className="h-6 w-6 shrink-0 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ef8606]/15 text-[11px] font-bold text-[#ef8606]">
                            {item.authorName.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <span className="truncate font-semibold text-[#231a0f]">
                          {item.authorName}
                        </span>
                        <CheckCircle2 size={13} className="shrink-0 text-emerald-600" />
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-[11px] text-[#888888]">
                          {formatDate(item.createdAtMs, lang)}
                        </span>
                        {canDelete &&
                          (isConfirmingDelete ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  void handleDeleteSubmission(item.id);
                                }}
                                className="rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700 cursor-pointer"
                              >
                                {lang === 'en' ? 'Delete' : 'Eliminar'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                aria-label={t.adminCancelEdit}
                                className="flex h-7 w-7 items-center justify-center rounded-full border border-[#dddddd] text-[#666666] hover:bg-neutral-100 cursor-pointer"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              aria-label={t.deleteComment}
                              className="flex h-8 w-8 items-center justify-center rounded-full text-[#888888] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 size={15} />
                            </button>
                          ))}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <PanoramicCameraModal
        isOpen={showCameraModal}
        onClose={() => setShowCameraModal(false)}
        onCaptured={(result) => {
          setCapturedMedia(result);
          setShowCameraModal(false);
          setShowComposer(true);
        }}
        lang={lang}
      />

      <PanoramaModal
        item={viewerItem}
        onClose={() => setViewerItem(null)}
        lang={lang}
      />

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 w-[90%] max-w-md -translate-x-1/2 rounded-xl bg-[#231a0f] px-4 py-3 text-center text-xs font-semibold text-white shadow-lg"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
};
