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
  Clock,
  CloudOff,
  Compass,
  Heart,
  ImagePlus,
  MapPin,
  MessageCircle,
  Send,
  Share2,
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

type CommunityLikeRecord = {
  id: string;
  photoId: string;
  uid: string;
  authorName: string;
};

type CommunityCommentRecord = {
  id: string;
  photoId: string;
  authorUid: string;
  authorName: string;
  authorPhoto: string;
  text: string;
  createdAtMs: number;
};

type CommunityScreenProps = {
  lang: Language;
  highlightedPhotoId?: string;
};

function chunkArray<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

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

export const CommunityScreen: React.FC<CommunityScreenProps> = ({
  lang,
  highlightedPhotoId,
}) => {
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

  // Social state: likes & comments keyed by photoId
  const [likesByPhoto, setLikesByPhoto] = useState<Record<string, CommunityLikeRecord[]>>({});
  const [commentsByPhoto, setCommentsByPhoto] = useState<
    Record<string, CommunityCommentRecord[]>
  >({});
  const [openCommentsIds, setOpenCommentsIds] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentErrors, setCommentErrors] = useState<Record<string, string | null>>({});
  const [submittingCommentId, setSubmittingCommentId] = useState<string | null>(null);
  const [likingPhotoId, setLikingPhotoId] = useState<string | null>(null);

  // Composer state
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
  const openedHighlightRef = useRef<string | null>(null);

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

  // Subscribe to likes and comments for visible approved photos in Firestore `in` batches of 30
  const photoIdsKey = useMemo(
    () =>
      approvedPhotos
        .slice(0, 90)
        .map((p) => p.id)
        .join(','),
    [approvedPhotos]
  );

  useEffect(() => {
    const ids = photoIdsKey ? photoIdsKey.split(',').filter(Boolean) : [];
    if (ids.length === 0) {
      setLikesByPhoto({});
      setCommentsByPhoto({});
      return;
    }

    const chunks = chunkArray(ids, 30);
    const likeChunkMaps: Record<number, Record<string, CommunityLikeRecord[]>> = {};
    const commentChunkMaps: Record<number, Record<string, CommunityCommentRecord[]>> = {};
    const unsubs: (() => void)[] = [];

    const mergeLikes = () => {
      const merged: Record<string, CommunityLikeRecord[]> = {};
      Object.values(likeChunkMaps).forEach((chunkMap) => {
        Object.entries(chunkMap).forEach(([photoId, list]) => {
          merged[photoId] = list;
        });
      });
      setLikesByPhoto(merged);
    };

    const mergeComments = () => {
      const merged: Record<string, CommunityCommentRecord[]> = {};
      Object.values(commentChunkMaps).forEach((chunkMap) => {
        Object.entries(chunkMap).forEach(([photoId, list]) => {
          merged[photoId] = list.sort((a, b) => a.createdAtMs - b.createdAtMs);
        });
      });
      setCommentsByPhoto(merged);
    };

    chunks.forEach((chunk, chunkIdx) => {
      const likesQ = query(
        collection(db, 'community_likes'),
        where('photoId', 'in', chunk)
      );
      unsubs.push(
        onSnapshot(
          likesQ,
          (snap) => {
            const grouped: Record<string, CommunityLikeRecord[]> = {};
            snap.docs.forEach((d) => {
              const data = d.data();
              const photoId = String(data.photoId ?? '');
              if (!photoId) return;
              if (!grouped[photoId]) grouped[photoId] = [];
              grouped[photoId].push({
                id: d.id,
                photoId,
                uid: String(data.uid ?? ''),
                authorName: String(data.authorName ?? ''),
              });
            });
            likeChunkMaps[chunkIdx] = grouped;
            mergeLikes();
          },
          (error) => {
            if (navigator.onLine) {
              handleFirestoreError(error, OperationType.LIST, 'community_likes');
            }
          }
        )
      );

      const commentsQ = query(
        collection(db, 'community_comments'),
        where('photoId', 'in', chunk)
      );
      unsubs.push(
        onSnapshot(
          commentsQ,
          (snap) => {
            const grouped: Record<string, CommunityCommentRecord[]> = {};
            snap.docs.forEach((d) => {
              const data = d.data();
              const ts = data.createdAt as Timestamp | undefined;
              const photoId = String(data.photoId ?? '');
              if (!photoId) return;
              if (!grouped[photoId]) grouped[photoId] = [];
              grouped[photoId].push({
                id: d.id,
                photoId,
                authorUid: String(data.authorUid ?? ''),
                authorName: String(data.authorName ?? 'Visitante'),
                authorPhoto: String(data.authorPhoto ?? ''),
                text: String(data.text ?? ''),
                createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
              });
            });
            commentChunkMaps[chunkIdx] = grouped;
            mergeComments();
          },
          (error) => {
            if (navigator.onLine) {
              handleFirestoreError(error, OperationType.LIST, 'community_comments');
            }
          }
        )
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [photoIdsKey]);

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

  // Open shared photo link automatically once loaded
  useEffect(() => {
    if (!highlightedPhotoId || openedHighlightRef.current === highlightedPhotoId) return;
    const matched = approvedPhotos.find((p) => p.id === highlightedPhotoId);
    if (!matched) return;
    openedHighlightRef.current = highlightedPhotoId;
    setOpenCommentsIds((prev) => ({ ...prev, [matched.id]: true }));
    setViewerItem({
      title: matched.title,
      subtitle: `${matched.locationName} · ${categoryLabels[matched.category]}`,
      description: matched.description,
      imageUrl: matched.imageDataUrl,
      authorName: matched.authorName,
      authorPhoto: matched.authorPhoto,
      is360: matched.is360,
    });
  }, [highlightedPhotoId, approvedPhotos, categoryLabels]);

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

  const handleToggleLike = async (item: CommunityPhotoRecord) => {
    const activeUser = user;
    if (!activeUser) {
      const signed = await signInWithGoogle();
      if (!signed) {
        setToastMsg(t.communitySignInToInteract);
        return;
      }
      return;
    }
    if (!activeUser.emailVerified || likingPhotoId === item.id) return;

    const likeId = `${item.id}_${activeUser.uid}`;
    const existingLikes = likesByPhoto[item.id] ?? [];
    const alreadyLiked = existingLikes.some((l) => l.uid === activeUser.uid);

    setLikingPhotoId(item.id);
    try {
      if (alreadyLiked) {
        await deleteDoc(doc(db, 'community_likes', likeId));
      } else {
        await setDoc(doc(db, 'community_likes', likeId), {
          photoId: item.id,
          uid: activeUser.uid,
          authorName: (
            activeUser.displayName ||
            activeUser.email?.split('@')[0] ||
            'Visitante'
          ).slice(0, 100),
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(
        error,
        alreadyLiked ? OperationType.DELETE : OperationType.CREATE,
        `community_likes/${likeId}`
      );
    } finally {
      setLikingPhotoId(null);
    }
  };

  const handleAddComment = async (item: CommunityPhotoRecord, e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (!user.emailVerified) return;

    const rawText = commentDrafts[item.id] ?? '';
    const mod = moderateComment(rawText, lang);
    if (!mod.allowed) {
      setCommentErrors((prev) => ({ ...prev, [item.id]: mod.message }));
      return;
    }

    const cleanText = mod.cleanText.slice(0, 400);
    if (cleanText.length < 2) {
      setCommentErrors((prev) => ({
        ...prev,
        [item.id]:
          lang === 'en'
            ? 'Please write at least 2 characters.'
            : 'Escribe al menos 2 caracteres.',
      }));
      return;
    }

    setCommentErrors((prev) => ({ ...prev, [item.id]: null }));
    setSubmittingCommentId(item.id);
    const commentId = `cc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    try {
      await setDoc(doc(db, 'community_comments', commentId), {
        photoId: item.id,
        authorUid: user.uid,
        authorName: (user.displayName || user.email?.split('@')[0] || 'Visitante').slice(
          0,
          100
        ),
        authorPhoto: (user.photoURL || '').slice(0, 500),
        text: cleanText,
        createdAt: serverTimestamp(),
      });
      setCommentDrafts((prev) => ({ ...prev, [item.id]: '' }));
      setOpenCommentsIds((prev) => ({ ...prev, [item.id]: true }));
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `community_comments/${commentId}`);
    } finally {
      setSubmittingCommentId(null);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deleteDoc(doc(db, 'community_comments', commentId));
      setToastMsg(t.toastCommentDeleted);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `community_comments/${commentId}`);
    }
  };

  const handleSharePhoto = async (item: CommunityPhotoRecord) => {
    const shareUrl = `${window.location.origin}/#/community?photo=${encodeURIComponent(
      item.id
    )}`;
    const shareText = `${item.title} (${item.locationName}) — Motupe360°`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${item.title} – Motupe360`,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or native share unsupported; fall back to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
      setToastMsg(t.communityToastLinkCopied);
    } catch {
      setToastMsg(t.toastShareError);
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
    <div className="min-h-screen bg-[#f6f7f9] px-4 pt-5 pb-24 transition-colors duration-200 dark:bg-[#0b0d11] sm:px-6">
      <div className="mx-auto max-w-5xl">
        {/* Editorial Social Header */}
        <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#0d9488] uppercase dark:text-[#2dd4bf]">
              Motupe360 · Red de viajeros
            </p>
            <h1 className="font-display mt-1 text-2xl font-semibold tracking-tight text-[#111318] dark:text-white sm:text-3xl">
              {t.communityTitle}
            </h1>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#4b5563] dark:text-[#9ca3af]">
              {t.communitySubtitle}
            </p>
          </div>
        </header>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleFilePicked(e)}
          className="hidden"
        />

        {/* Composer / Share Bar */}
        {!user ? (
          <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-[#e5e7eb] bg-white p-5 dark:border-[#242a36] dark:bg-[#141820] sm:flex-row sm:items-center">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-[#111318] dark:text-white">
                {t.communitySignInCardTitle}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#4b5563] dark:text-[#9ca3af] sm:text-sm">
                {t.communitySignInCardDesc}
              </p>
              {authError && (
                <p className="mt-2 text-xs font-semibold text-red-600 dark:text-red-400">
                  {authError}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={isSigningIn}
              onClick={() => void signInWithGoogle()}
              className="flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#ef8606] px-5 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#d97704] disabled:opacity-60 cursor-pointer"
            >
              <Camera size={17} />
              <span>{isSigningIn ? t.signingIn : t.communitySignInBtn}</span>
            </button>
          </div>
        ) : (
          <div className="mb-6 rounded-2xl border border-[#e5e7eb] bg-white p-4 dark:border-[#242a36] dark:bg-[#141820] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Usuario'}
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#ef8606] text-sm font-bold text-white">
                    {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#111318] dark:text-white">
                    {user.displayName || user.email}
                  </p>
                  <p className="text-xs text-[#6b7280] dark:text-[#9ca3af]">
                    {t.communityRuleBanner}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleOpenCamera()}
                  className="flex min-h-[44px] items-center gap-2 rounded-xl bg-[#ef8606] px-4 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#d97704] cursor-pointer"
                >
                  <Camera size={16} />
                  <span>{t.communityOpenCamera}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleTriggerUpload()}
                  className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[#e5e7eb] bg-[#f6f7f9] px-4 text-xs font-semibold text-[#111318] whitespace-nowrap transition-colors hover:bg-[#ebedf2] dark:border-[#2e3545] dark:bg-[#1c212c] dark:text-white dark:hover:bg-[#242a36] cursor-pointer"
                >
                  <ImagePlus size={16} className="text-[#ef8606]" />
                  <span>{t.communityUploadPhoto}</span>
                </button>
              </div>
            </div>

            {showComposer && (
              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="mt-4 space-y-3 border-t border-[#e5e7eb] pt-4 dark:border-[#242a36]"
              >
                {capturedMedia && (
                  <div className="relative overflow-hidden rounded-xl bg-black">
                    <img
                      src={capturedMedia.dataUrl}
                      alt={title || t.cameraPreviewTitle}
                      className="h-56 w-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => setCapturedMedia(null)}
                      aria-label={t.closeLabel}
                      className="absolute top-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#111318] dark:text-white">
                      {t.communityPlaceTitleLabel}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={90}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={t.communityPlaceTitlePlaceholder}
                      className="w-full rounded-xl border border-[#e5e7eb] bg-[#f6f7f9] px-3.5 py-2.5 text-sm text-[#111318] focus:border-[#ef8606] focus:bg-white focus:outline-none dark:border-[#2e3545] dark:bg-[#1c212c] dark:text-white dark:placeholder:text-[#6b7280] dark:focus:bg-[#141820]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#111318] dark:text-white">
                      {t.communityLocationLabel}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={locationName}
                      onChange={(e) => setLocationName(e.target.value)}
                      placeholder={t.communityLocationPlaceholder}
                      className="w-full rounded-xl border border-[#e5e7eb] bg-[#f6f7f9] px-3.5 py-2.5 text-sm text-[#111318] focus:border-[#ef8606] focus:bg-white focus:outline-none dark:border-[#2e3545] dark:bg-[#1c212c] dark:text-white dark:placeholder:text-[#6b7280] dark:focus:bg-[#141820]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#111318] dark:text-white">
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
                        className={`min-h-[40px] rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          category === cat
                            ? 'bg-[#111318] text-white dark:bg-[#ef8606]'
                            : 'border border-[#e5e7eb] bg-[#f6f7f9] text-[#4b5563] hover:bg-[#ebedf2] dark:border-[#2e3545] dark:bg-[#1c212c] dark:text-[#d1d5db] dark:hover:bg-[#242a36]'
                        }`}
                      >
                        {categoryLabels[cat]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#111318] dark:text-white">
                    {t.communityDescriptionLabel}
                  </label>
                  <textarea
                    required
                    maxLength={500}
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t.communityDescriptionPlaceholder}
                    className="w-full resize-y rounded-xl border border-[#e5e7eb] bg-[#f6f7f9] p-3 text-sm text-[#111318] focus:border-[#ef8606] focus:bg-white focus:outline-none dark:border-[#2e3545] dark:bg-[#1c212c] dark:text-white dark:placeholder:text-[#6b7280] dark:focus:bg-[#141820]"
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[#374151] dark:text-[#d1d5db]">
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
                    className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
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
                    className="min-h-[44px] rounded-xl border border-[#e5e7eb] px-4 text-xs font-semibold text-[#4b5563] hover:bg-[#f6f7f9] dark:border-[#2e3545] dark:text-[#d1d5db] dark:hover:bg-[#1c212c] cursor-pointer"
                  >
                    {t.adminCancelEdit}
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex min-h-[44px] items-center gap-2 rounded-xl bg-[#ef8606] px-5 text-xs font-semibold text-white hover:bg-[#d97704] disabled:opacity-55 cursor-pointer"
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
            <h2 className="mb-2.5 text-sm font-bold text-[#111318] dark:text-white">
              {t.communityMySubmissions}
            </h2>
            <div className="space-y-2.5">
              {queuedSubmissions.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900/50 dark:bg-amber-950/30"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={item.imageDataUrl}
                      alt={item.title}
                      className="h-14 w-20 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#111318] dark:text-white">
                        {item.title}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                        <CloudOff size={12} />
                        <span>{t.communityQueuedOffline}</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteQueued(item.id)}
                    aria-label={t.deleteComment}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#6b7280] hover:bg-red-50 hover:text-red-600 dark:text-[#9ca3af] dark:hover:bg-red-950/40 dark:hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}

              {pendingOrRejectedMine.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#e5e7eb] bg-white p-3 dark:border-[#242a36] dark:bg-[#141820]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={item.imageDataUrl}
                      alt={item.title}
                      className="h-14 w-20 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#111318] dark:text-white">
                        {item.title}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold">
                        {item.status === 'pending' ? (
                          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                            <Clock size={12} /> {t.communityStatusPending}
                          </span>
                        ) : (
                          <span className="text-red-600 dark:text-red-400">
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
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#6b7280] hover:bg-red-50 hover:text-red-600 dark:text-[#9ca3af] dark:hover:bg-red-950/40 dark:hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Category Filter Segmented Strip */}
        <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1">
          {(
            ['all', 'viewpoint', 'nature', 'culture', 'religious'] as const
          ).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[40px] shrink-0 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[#111318] text-white dark:bg-[#ef8606]'
                  : 'border border-[#e5e7eb] bg-white text-[#4b5563] hover:bg-[#f1f3f6] dark:border-[#242a36] dark:bg-[#141820] dark:text-[#d1d5db] dark:hover:bg-[#1c212c]'
              }`}
            >
              {cat === 'all' ? t.communityCatAll : categoryLabels[cat]}
            </button>
          ))}
        </div>

        {/* Social Photo Feed */}
        {loadingFeed ? (
          <div className="rounded-2xl border border-[#e5e7eb] bg-white p-10 text-center text-sm text-[#6b7280] dark:border-[#242a36] dark:bg-[#141820] dark:text-[#9ca3af]">
            {t.loading360}
          </div>
        ) : filteredPhotos.length === 0 ? (
          <div className="rounded-2xl border border-[#e5e7eb] bg-white p-10 text-center text-sm text-[#4b5563] dark:border-[#242a36] dark:bg-[#141820] dark:text-[#9ca3af]">
            {t.communityEmpty}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {filteredPhotos.map((item) => {
              const canDeletePost = Boolean(
                isAdmin || (user && user.uid === item.authorUid)
              );
              const isConfirmingDelete = confirmDeleteId === item.id;
              const postLikes = likesByPhoto[item.id] ?? [];
              const postComments = commentsByPhoto[item.id] ?? [];
              const isLikedByMe = Boolean(
                user && postLikes.some((l) => l.uid === user.uid)
              );
              const isCommentsOpen = Boolean(openCommentsIds[item.id]);
              const draftText = commentDrafts[item.id] ?? '';
              const draftErr = commentErrors[item.id];

              return (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white dark:border-[#242a36] dark:bg-[#141820]"
                >
                  {/* Card Author Header */}
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {item.authorPhoto ? (
                        <img
                          src={item.authorPhoto}
                          alt={item.authorName}
                          referrerPolicy="no-referrer"
                          className="h-9 w-9 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ef8606]/15 text-xs font-bold text-[#ef8606]">
                          {item.authorName.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#111318] dark:text-white">
                          {item.authorName}
                        </p>
                        <p className="flex items-center gap-1 truncate text-[11px] text-[#6b7280] dark:text-[#9ca3af]">
                          <MapPin size={11} className="shrink-0 text-[#ef8606]" />
                          <span className="truncate">{item.locationName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0">{formatDate(item.createdAtMs, lang)}</span>
                        </p>
                      </div>
                    </div>

                    {canDeletePost &&
                      (isConfirmingDelete ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void handleDeleteSubmission(item.id);
                            }}
                            className="min-h-[34px] rounded-lg bg-red-600 px-2.5 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer"
                          >
                            {t.communityDeletePost}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            aria-label={t.adminCancelEdit}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#e5e7eb] text-[#4b5563] hover:bg-[#f6f7f9] dark:border-[#2e3545] dark:text-[#d1d5db] dark:hover:bg-[#1c212c] cursor-pointer"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={t.communityDeletePost}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#6b7280] transition-colors hover:bg-red-50 hover:text-red-600 dark:text-[#9ca3af] dark:hover:bg-red-950/40 dark:hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 size={16} />
                        </button>
                      ))}
                  </div>

                  {/* Photo Frame */}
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
                    className="group relative block w-full overflow-hidden bg-black text-left cursor-pointer"
                  >
                    <img
                      src={item.imageDataUrl}
                      alt={item.title}
                      className="h-64 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 via-black/30 to-transparent px-4 py-2.5 text-white">
                      <span className="flex items-center gap-1.5 text-xs font-semibold">
                        {item.is360 ? (
                          <Compass size={14} className="text-[#ef8606]" />
                        ) : (
                          <Camera size={14} className="text-[#ef8606]" />
                        )}
                        {item.is360 ? t.communityOpen360Real : t.communityOpen360}
                      </span>
                      {item.is360 && (
                        <span className="text-[11px] font-semibold text-white/90">360°</span>
                      )}
                    </div>
                  </button>

                  {/* Social Action Strip: Like, Comment, Share */}
                  <div className="flex items-center justify-between gap-1 border-b border-[#f0f2f5] px-3 py-1.5 dark:border-[#242a36]">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={likingPhotoId === item.id}
                        onClick={() => void handleToggleLike(item)}
                        aria-label={isLikedByMe ? t.communityLiked : t.communityLike}
                        className={`flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                          isLikedByMe
                            ? 'bg-rose-50/70 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400'
                            : 'text-[#374151] hover:bg-[#f6f7f9] dark:text-[#d1d5db] dark:hover:bg-[#1c212c]'
                        }`}
                      >
                        <Heart
                          size={17}
                          className={
                            isLikedByMe
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-[#4b5563] dark:text-[#9ca3af]'
                          }
                          fill={isLikedByMe ? '#e11d48' : 'none'}
                        />
                        <span className="tabular-nums">{postLikes.length}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenCommentsIds((prev) => ({
                            ...prev,
                            [item.id]: !prev[item.id],
                          }))
                        }
                        aria-expanded={isCommentsOpen}
                        aria-label={t.communityCommentsBtn}
                        className={`flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                          isCommentsOpen
                            ? 'bg-[#f6f7f9] text-[#ef8606] dark:bg-[#1c212c]'
                            : 'text-[#374151] hover:bg-[#f6f7f9] dark:text-[#d1d5db] dark:hover:bg-[#1c212c]'
                        }`}
                      >
                        <MessageCircle
                          size={17}
                          className={
                            isCommentsOpen
                              ? 'text-[#ef8606]'
                              : 'text-[#4b5563] dark:text-[#9ca3af]'
                          }
                        />
                        <span className="tabular-nums">{postComments.length}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleSharePhoto(item)}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#f6f7f9] dark:text-[#d1d5db] dark:hover:bg-[#1c212c] cursor-pointer"
                    >
                      <Share2 size={16} className="text-[#4b5563] dark:text-[#9ca3af]" />
                      <span>{t.communityShareBtn}</span>
                    </button>
                  </div>

                  {/* Title, Unboxed Metadata & Caption */}
                  <div className="px-4 py-3.5">
                    <div className="text-xs font-semibold text-[#0d9488] dark:text-[#2dd4bf]">
                      {categoryLabels[item.category]}
                    </div>
                    <h2 className="font-display mt-0.5 text-lg font-semibold leading-snug text-[#111318] dark:text-white">
                      {item.title}
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#374151] dark:text-[#d1d5db]">
                      {item.description}
                    </p>
                  </div>

                  {/* Expandable Inline Comments Thread */}
                  {isCommentsOpen && (
                    <div className="border-t border-[#f0f2f5] bg-[#f9fafb] px-4 py-3.5 dark:border-[#242a36] dark:bg-[#0f131a]">
                      {postComments.length === 0 ? (
                        <p className="mb-3 text-xs text-[#6b7280] dark:text-[#9ca3af]">
                          {t.communityNoComments}
                        </p>
                      ) : (
                        <div className="mb-3 max-h-56 space-y-2.5 overflow-y-auto pr-1">
                          {postComments.map((cmt) => {
                            const canDeleteComment = Boolean(
                              isAdmin || (user && user.uid === cmt.authorUid)
                            );
                            return (
                              <div
                                key={cmt.id}
                                className="flex items-start justify-between gap-2 text-xs"
                              >
                                <div className="flex min-w-0 items-start gap-2">
                                  {cmt.authorPhoto ? (
                                    <img
                                      src={cmt.authorPhoto}
                                      alt={cmt.authorName}
                                      referrerPolicy="no-referrer"
                                      className="mt-0.5 h-6 w-6 shrink-0 rounded-full object-cover"
                                    />
                                  ) : (
                                    <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ef8606]/15 text-[10px] font-bold text-[#ef8606]">
                                      {cmt.authorName.charAt(0).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="leading-snug text-[#111318] dark:text-white">
                                      <span className="mr-1.5 font-bold">
                                        {cmt.authorName}
                                      </span>
                                      <span className="text-[#374151] dark:text-[#d1d5db]">
                                        {cmt.text}
                                      </span>
                                    </p>
                                    <p className="mt-0.5 text-[10px] text-[#6b7280] dark:text-[#9ca3af]">
                                      {formatDate(cmt.createdAtMs, lang)}
                                    </p>
                                  </div>
                                </div>
                                {canDeleteComment && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteComment(cmt.id)}
                                    aria-label={t.deleteComment}
                                    className="shrink-0 rounded-md p-1 text-[#6b7280] hover:bg-red-50 hover:text-red-600 dark:text-[#9ca3af] dark:hover:bg-red-950/40 dark:hover:text-red-400 cursor-pointer"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {!user ? (
                        <button
                          type="button"
                          onClick={() => void signInWithGoogle()}
                          className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#e5e7eb] bg-white px-3 text-xs font-semibold text-[#111318] hover:bg-[#f1f3f6] dark:border-[#2e3545] dark:bg-[#141820] dark:text-white dark:hover:bg-[#1c212c] cursor-pointer"
                        >
                          <MessageCircle size={14} className="text-[#ef8606]" />
                          <span>{t.communitySignInToInteract}</span>
                        </button>
                      ) : (
                        <form onSubmit={(e) => void handleAddComment(item, e)}>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              maxLength={400}
                              value={draftText}
                              onChange={(e) => {
                                setCommentDrafts((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }));
                                if (draftErr) {
                                  setCommentErrors((prev) => ({
                                    ...prev,
                                    [item.id]: null,
                                  }));
                                }
                              }}
                              placeholder={t.communityCommentPlaceholder}
                              className="min-w-0 flex-1 rounded-xl border border-[#e5e7eb] bg-white px-3 py-2 text-xs text-[#111318] placeholder:text-[#6b7280] focus:border-[#ef8606] focus:outline-none dark:border-[#2e3545] dark:bg-[#141820] dark:text-white dark:placeholder:text-[#9ca3af]"
                            />
                            <button
                              type="submit"
                              disabled={
                                submittingCommentId === item.id ||
                                draftText.trim().length === 0
                              }
                              className="flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-[#111318] px-3.5 text-xs font-semibold text-white hover:bg-[#272b35] disabled:opacity-45 dark:bg-[#ef8606] dark:hover:bg-[#d97704] cursor-pointer"
                            >
                              <Send size={13} />
                              <span>{t.communityCommentSend}</span>
                            </button>
                          </div>
                          {draftErr && (
                            <p className="mt-1.5 text-[11px] font-medium text-red-600 dark:text-red-400">
                              {draftErr}
                            </p>
                          )}
                        </form>
                      )}
                    </div>
                  )}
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
          className="fixed bottom-20 left-1/2 z-50 w-[90%] max-w-md -translate-x-1/2 rounded-xl bg-[#111318] px-4 py-3 text-center text-xs font-semibold text-white shadow-lg dark:border dark:border-[#2e3545]"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
};
