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
  Flag,
  LogOut,
  MessageSquare,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Language, uiText } from '../i18n/translations';
import { invalidatePlaceSummaryCache } from '../utils/cloudSync';
import { moderateComment } from '../utils/moderation';

export type CommentItem = {
  id: string;
  placeId: string;
  placeName: string;
  authorUid: string;
  authorName: string;
  authorPhoto: string;
  text: string;
  createdAtMs: number;
};

type ReportReason = 'offensive' | 'disrespect_cruz' | 'violence' | 'spam';

type PlaceCommentsProps = {
  placeId: string;
  placeName: string;
  lang: Language;
  onToast: (msg: string) => void;
};

function formatCommentDate(ms: number, lang: Language): string {
  if (!ms) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'es-PE', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export const PlaceComments: React.FC<PlaceCommentsProps> = ({
  placeId,
  placeName,
  lang,
  onToast,
}) => {
  const { user, isAdmin, isSigningIn, authError, signInWithGoogle, signOutUser } = useAuth();
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loadingComments, setLoadingComments] = useState(true);
  const [commentText, setCommentText] = useState('');
  const [moderationError, setModerationError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reportingCommentId, setReportingCommentId] = useState<string | null>(null);
  const [reportedIds, setReportedIds] = useState<string[]>([]);

  const t = uiText[lang];

  useEffect(() => {
    setLoadingComments(true);
    setModerationError(null);
    setReportingCommentId(null);
    const commentsQuery = query(
      collection(db, 'comments'),
      where('placeId', '==', placeId)
    );

    const unsubscribe = onSnapshot(
      commentsQuery,
      (snapshot) => {
        const items: CommentItem[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          const ts = data.createdAt as Timestamp | undefined;
          return {
            id: docSnap.id,
            placeId: String(data.placeId ?? ''),
            placeName: String(data.placeName ?? ''),
            authorUid: String(data.authorUid ?? ''),
            authorName: String(data.authorName ?? 'Visitante'),
            authorPhoto: String(data.authorPhoto ?? ''),
            text: String(data.text ?? ''),
            createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
          };
        });
        items.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setComments(items);
        setLoadingComments(false);
      },
      (error) => {
        setLoadingComments(false);
        if (navigator.onLine) {
          handleFirestoreError(error, OperationType.LIST, `comments?placeId=${placeId}`);
        }
      }
    );

    return () => unsubscribe();
  }, [placeId]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) return;

    const moderation = moderateComment(commentText, lang);
    if (!moderation.allowed) {
      setModerationError(moderation.message);
      return;
    }

    setModerationError(null);
    setIsSubmitting(true);
    const commentId = `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const path = `comments/${commentId}`;

    try {
      await setDoc(doc(db, 'comments', commentId), {
        placeId: placeId.slice(0, 80),
        placeName: placeName.slice(0, 120),
        authorUid: user.uid,
        authorName: (user.displayName || user.email?.split('@')[0] || 'Visitante').slice(0, 100),
        authorPhoto: (user.photoURL || '').slice(0, 500),
        text: moderation.cleanText,
        createdAt: serverTimestamp(),
      });
      setCommentText('');
      invalidatePlaceSummaryCache();
      onToast(t.toastCommentPublished);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    const path = `comments/${commentId}`;
    try {
      await deleteDoc(doc(db, 'comments', commentId));
      invalidatePlaceSummaryCache();
      onToast(t.toastCommentDeleted);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const handleOpenReport = async (commentId: string) => {
    if (!user) {
      const loggedIn = await signInWithGoogle();
      if (!loggedIn) return;
    }
    setReportingCommentId((prev) => (prev === commentId ? null : commentId));
  };

  const handleSubmitReport = async (item: CommentItem, reason: ReportReason) => {
    if (!user || !user.emailVerified) return;
    const reportId = `${item.id}_${user.uid}`;
    const path = `comment_reports/${reportId}`;

    try {
      await setDoc(doc(db, 'comment_reports', reportId), {
        commentId: item.id,
        placeId: item.placeId.slice(0, 80),
        placeName: (item.placeName || placeName).slice(0, 120),
        commentText: item.text.slice(0, 500),
        commentAuthorName: item.authorName.slice(0, 100),
        reporterUid: user.uid,
        reporterName: (user.displayName || user.email?.split('@')[0] || 'Usuario').slice(0, 100),
        reason,
        createdAt: serverTimestamp(),
      });
      setReportedIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
      setReportingCommentId(null);
      onToast(t.toastReportSent);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  return (
    <section aria-labelledby="comments-heading">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2
          id="comments-heading"
          className="flex items-center gap-2 text-xl font-bold text-[#111318] dark:text-white"
        >
          <MessageSquare size={20} className="text-[#ef8606]" />
          <span>
            {t.commentsTitle} ({comments.length})
          </span>
        </h2>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#0d9488]/10 px-2.5 py-1 text-[11px] font-semibold text-[#0d9488] dark:bg-[#2dd4bf]/15 dark:text-[#2dd4bf]">
          <ShieldCheck size={13} />
          {t.commentsModerationBadge}
        </span>
      </div>

      {/* Comment Composer or Google Sign-In Prompt */}
      {!user ? (
        <div className="mb-5 rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-xs dark:border-[#242a36] dark:bg-[#141820]">
          <p className="text-sm leading-relaxed text-[#374151] dark:text-[#d1d5db]">
            {t.commentsSignInPrompt}
          </p>
          {authError && (
            <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
              {authError}
            </p>
          )}
          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => void signInWithGoogle()}
            className="mt-3 flex w-full items-center justify-center gap-2.5 rounded-full bg-[#ef8606] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#d97704] disabled:opacity-60 cursor-pointer"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.98h5.27c-.23 1.25-.94 2.31-2 3.01v2.5h3.23c1.89-1.74 2.97-4.3 2.97-7.35 0-.65-.06-1.28-.17-1.89z"
              />
              <path
                fill="currentColor"
                d="M12.18 22c2.7 0 4.97-.9 6.62-2.41l-3.23-2.5c-.9.6-2.05.96-3.39.96-2.61 0-4.82-1.76-5.61-4.13H3.24v2.58C4.88 19.77 8.27 22 12.18 22z"
              />
              <path
                fill="currentColor"
                d="M6.57 13.92a5.88 5.88 0 0 1 0-3.84V7.5H3.24a9.98 9.98 0 0 0 0 9l3.33-2.58z"
              />
              <path
                fill="currentColor"
                d="M12.18 5.95c1.47 0 2.79.5 3.83 1.5l2.87-2.87C17.14 2.96 14.88 2 12.18 2 8.27 2 4.88 4.23 3.24 7.5l3.33 2.58c.79-2.37 3-4.13 5.61-4.13z"
              />
            </svg>
            <span>{isSigningIn ? t.signingIn : t.signInGoogleToComment}</span>
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => void handlePublish(e)}
          className="mb-5 rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-xs dark:border-[#242a36] dark:bg-[#141820]"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Usuario'}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 shrink-0 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ef8606] text-xs font-bold text-white">
                  {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#111318] dark:text-white">
                  {user.displayName || user.email}
                </p>
                <p className="truncate text-[11px] text-[#6b7280] dark:text-[#9ca3af]">
                  {t.commentingAs}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#e5e7eb] px-2.5 py-1 text-[11px] font-semibold text-[#4b5563] hover:bg-[#f6f7f9] dark:border-[#2e3545] dark:text-[#d1d5db] dark:hover:bg-[#1c212c] cursor-pointer"
            >
              <LogOut size={12} />
              <span>{t.signOut}</span>
            </button>
          </div>

          <textarea
            value={commentText}
            onChange={(e) => {
              setCommentText(e.target.value);
              if (moderationError) setModerationError(null);
            }}
            maxLength={500}
            rows={3}
            placeholder={t.commentsPlaceholder}
            className="w-full resize-y rounded-lg border border-[#e5e7eb] bg-[#f6f7f9] p-3 text-sm text-[#111318] placeholder:text-[#6b7280] focus:border-[#ef8606] focus:bg-white focus:outline-none dark:border-[#2e3545] dark:bg-[#1c212c] dark:text-white dark:placeholder:text-[#9ca3af] dark:focus:bg-[#0f131a]"
          />

          <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#6b7280] dark:text-[#9ca3af]">
            <span>{t.commentsRespectHint}</span>
            <span>{commentText.length}/500</span>
          </div>

          {moderationError && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
            >
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>{moderationError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || commentText.trim().length === 0}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-[#ef8606] py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#d97704] disabled:opacity-55 cursor-pointer"
          >
            <Send size={16} />
            <span>{isSubmitting ? t.publishingComment : t.publishComment}</span>
          </button>
        </form>
      )}

      {/* Published Comments List Underneath */}
      <div className="space-y-3">
        {loadingComments ? (
          <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 text-center text-xs text-[#6b7280] shadow-xs dark:border-[#242a36] dark:bg-[#141820] dark:text-[#9ca3af]">
            {t.loadingComments}
          </div>
        ) : comments.length === 0 ? (
          <div className="rounded-xl border border-[#e5e7eb] bg-white p-5 text-center shadow-xs dark:border-[#242a36] dark:bg-[#141820]">
            <p className="text-sm font-semibold text-[#111318] dark:text-white">
              {t.noCommentsYet}
            </p>
            <p className="mt-1 text-xs text-[#6b7280] dark:text-[#9ca3af]">
              {t.beFirstComment}
            </p>
          </div>
        ) : (
          comments.map((item) => {
            const canDelete = Boolean(
              user && (user.uid === item.authorUid || isAdmin)
            );
            const canReport = !user || user.uid !== item.authorUid;
            const isReported = reportedIds.includes(item.id);
            const isPickingReason = reportingCommentId === item.id;

            return (
              <article
                key={item.id}
                className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-xs dark:border-[#242a36] dark:bg-[#141820]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {item.authorPhoto ? (
                      <img
                        src={item.authorPhoto}
                        alt={item.authorName}
                        referrerPolicy="no-referrer"
                        className="h-9 w-9 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ef8606]/15 text-sm font-bold text-[#ef8606]">
                        {item.authorName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-[#111318] dark:text-white">
                        {item.authorName}
                      </h3>
                      <p className="text-[11px] text-[#6b7280] dark:text-[#9ca3af]">
                        {formatCommentDate(item.createdAtMs, lang)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    {canReport && (
                      <button
                        type="button"
                        disabled={isReported}
                        onClick={() => void handleOpenReport(item.id)}
                        aria-label={t.reportComment}
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                          isReported
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                            : 'text-[#6b7280] hover:bg-[#f6f7f9] hover:text-[#111318] dark:text-[#9ca3af] dark:hover:bg-[#1c212c] dark:hover:text-white'
                        }`}
                      >
                        <Flag size={13} />
                        <span>{isReported ? t.reportedComment : t.reportComment}</span>
                      </button>
                    )}

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id)}
                        aria-label={t.deleteComment}
                        className="rounded-full p-1.5 text-[#6b7280] transition-colors hover:bg-red-50 hover:text-red-600 dark:text-[#9ca3af] dark:hover:bg-red-950/40 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-[#374151] dark:text-[#d1d5db]">
                  {item.text}
                </p>

                {isPickingReason && !isReported && (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 dark:border-amber-900/50 dark:bg-amber-950/30">
                    <p className="mb-1.5 text-[11px] font-bold text-[#92400e] dark:text-amber-300">
                      {t.reportReasonTitle}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { key: 'offensive', label: t.reportReasonOffensive },
                          { key: 'disrespect_cruz', label: t.reportReasonCruz },
                          { key: 'violence', label: t.reportReasonViolence },
                          { key: 'spam', label: t.reportReasonSpam },
                        ] as { key: ReportReason; label: string }[]
                      ).map((reason) => (
                        <button
                          key={reason.key}
                          type="button"
                          onClick={() => void handleSubmitReport(item, reason.key)}
                          className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#111318] hover:bg-amber-100 dark:border-amber-800 dark:bg-[#141820] dark:text-white dark:hover:bg-amber-900/40 cursor-pointer"
                        >
                          {reason.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
};
