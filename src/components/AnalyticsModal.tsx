import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  Timestamp,
} from 'firebase/firestore';
import {
  BarChart3,
  Eye,
  Flag,
  Monitor,
  RefreshCw,
  Smartphone,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getPlaceText, places } from '../data/places';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Language, uiText } from '../i18n/translations';
import { invalidatePlaceSummaryCache } from '../utils/cloudSync';

type AdminUserRecord = {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  visitCount: number;
  lastPlaceId: string;
  deviceType: string;
  lastSeenAtMs: number;
};

type AdminVisitRecord = {
  id: string;
  visitorId: string;
  uid: string;
  visitorName: string;
  screen: string;
  placeId: string;
  deviceType: string;
  lang: string;
  referrer: string;
  createdAtMs: number;
};

type AdminCommentRecord = {
  id: string;
  placeId: string;
  placeName: string;
  authorUid: string;
  authorName: string;
  text: string;
  createdAtMs: number;
};

type AdminReportRecord = {
  id: string;
  commentId: string;
  placeName: string;
  commentText: string;
  commentAuthorName: string;
  reporterName: string;
  reason: string;
  createdAtMs: number;
};

type AnalyticsModalProps = {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
};

function formatDateTime(ms: number, lang: Language): string {
  if (!ms) return '-';
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'es-PE', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '-';
  }
}

export const AnalyticsModal: React.FC<AnalyticsModalProps> = ({
  isOpen,
  onClose,
  lang,
}) => {
  const { isAdmin } = useAuth();
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'comments' | 'reports'>('overview');
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [visits, setVisits] = useState<AdminVisitRecord[]>([]);
  const [comments, setComments] = useState<AdminCommentRecord[]>([]);
  const [reports, setReports] = useState<AdminReportRecord[]>([]);

  const t = uiText[lang];

  const loadAnalytics = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [usersSnap, visitsSnap, commentsSnap, reportsSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), orderBy('lastSeenAt', 'desc'), limit(200))),
        getDocs(query(collection(db, 'visits'), orderBy('createdAt', 'desc'), limit(500))),
        getDocs(query(collection(db, 'comments'), orderBy('createdAt', 'desc'), limit(200))),
        getDocs(query(collection(db, 'comment_reports'), orderBy('createdAt', 'desc'), limit(100))),
      ]);

      setUsers(
        usersSnap.docs.map((d) => {
          const data = d.data();
          const ts = data.lastSeenAt as Timestamp | undefined;
          return {
            uid: String(data.uid ?? d.id),
            displayName: String(data.displayName ?? ''),
            email: String(data.email ?? ''),
            photoURL: String(data.photoURL ?? ''),
            visitCount: typeof data.visitCount === 'number' ? data.visitCount : 1,
            lastPlaceId: String(data.lastPlaceId ?? ''),
            deviceType: String(data.deviceType ?? 'mobile'),
            lastSeenAtMs: ts?.toMillis ? ts.toMillis() : 0,
          };
        })
      );

      setVisits(
        visitsSnap.docs.map((d) => {
          const data = d.data();
          const ts = data.createdAt as Timestamp | undefined;
          return {
            id: d.id,
            visitorId: String(data.visitorId ?? ''),
            uid: String(data.uid ?? ''),
            visitorName: String(data.visitorName ?? 'Visitante'),
            screen: String(data.screen ?? 'welcome'),
            placeId: String(data.placeId ?? ''),
            deviceType: String(data.deviceType ?? 'mobile'),
            lang: String(data.lang ?? 'es'),
            referrer: String(data.referrer ?? 'direct'),
            createdAtMs: ts?.toMillis ? ts.toMillis() : 0,
          };
        })
      );

      setComments(
        commentsSnap.docs.map((d) => {
          const data = d.data();
          const ts = data.createdAt as Timestamp | undefined;
          return {
            id: d.id,
            placeId: String(data.placeId ?? ''),
            placeName: String(data.placeName ?? ''),
            authorUid: String(data.authorUid ?? ''),
            authorName: String(data.authorName ?? ''),
            text: String(data.text ?? ''),
            createdAtMs: ts?.toMillis ? ts.toMillis() : 0,
          };
        })
      );

      setReports(
        reportsSnap.docs.map((d) => {
          const data = d.data();
          const ts = data.createdAt as Timestamp | undefined;
          return {
            id: d.id,
            commentId: String(data.commentId ?? ''),
            placeName: String(data.placeName ?? ''),
            commentText: String(data.commentText ?? ''),
            commentAuthorName: String(data.commentAuthorName ?? ''),
            reporterName: String(data.reporterName ?? ''),
            reason: String(data.reason ?? ''),
            createdAtMs: ts?.toMillis ? ts.toMillis() : 0,
          };
        })
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'analytics_admin_dashboard');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isOpen && isAdmin) {
      void loadAnalytics();
    }
  }, [isOpen, isAdmin, loadAnalytics]);

  const usersByUid = useMemo(() => {
    const map = new Map<string, AdminUserRecord>();
    for (const u of users) {
      map.set(u.uid, u);
    }
    return map;
  }, [users]);

  const stats = useMemo(() => {
    const uniqueVisitors = new Set(visits.map((v) => v.visitorId)).size;
    const mobileCount = visits.filter((v) => v.deviceType === 'mobile').length;
    const desktopCount = visits.length - mobileCount;

    const placeCounts = new Map<string, number>();
    for (const v of visits) {
      if (v.placeId) {
        placeCounts.set(v.placeId, (placeCounts.get(v.placeId) ?? 0) + 1);
      }
    }

    const topPlaces = Array.from(placeCounts.entries())
      .map(([placeId, count]) => {
        const matched = places.find((p) => p.id === placeId);
        return {
          placeId,
          name: matched ? getPlaceText(matched, lang).name : placeId,
          count,
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const maxPlaceCount = topPlaces[0]?.count || 1;
    return { uniqueVisitors, mobileCount, desktopCount, topPlaces, maxPlaceCount };
  }, [visits, lang]);

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deleteDoc(doc(db, 'comments', commentId));
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      invalidatePlaceSummaryCache();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `comments/${commentId}`);
    }
  };

  const handleDismissReport = async (reportId: string) => {
    try {
      await deleteDoc(doc(db, 'comment_reports', reportId));
      setReports((prev) => prev.filter((r) => r.id !== reportId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `comment_reports/${reportId}`);
    }
  };

  const handleDeleteReportedComment = async (report: AdminReportRecord) => {
    try {
      await Promise.all([
        deleteDoc(doc(db, 'comments', report.commentId)),
        deleteDoc(doc(db, 'comment_reports', report.id)),
      ]);
      setComments((prev) => prev.filter((c) => c.id !== report.commentId));
      setReports((prev) => prev.filter((r) => r.commentId !== report.commentId));
      invalidatePlaceSummaryCache();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `comments/${report.commentId}`);
    }
  };

  if (!isOpen || !isAdmin) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="analytics-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-[#faf9f8] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e6e2dc] bg-white px-4 py-3.5">
          <div className="flex items-center gap-2">
            <BarChart3 size={20} className="text-[#ef8606]" />
            <h2 id="analytics-modal-title" className="text-base font-bold text-[#231a0f]">
              {t.analyticsTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAnalytics()}
              disabled={loading}
              aria-label={t.refreshAnalytics}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-100 text-[#444444] hover:bg-neutral-200 cursor-pointer"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.closeLabel}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-100 text-[#444444] hover:bg-neutral-200 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="flex gap-1 overflow-x-auto border-b border-[#e6e2dc] bg-white px-4 py-2">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-[#ef8606] text-white'
                : 'text-[#666666] hover:bg-neutral-100'
            }`}
          >
            {t.analyticsTabOverview}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'users'
                ? 'bg-[#ef8606] text-white'
                : 'text-[#666666] hover:bg-neutral-100'
            }`}
          >
            {t.analyticsTabUsers} ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('comments')}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'comments'
                ? 'bg-[#ef8606] text-white'
                : 'text-[#666666] hover:bg-neutral-100'
            }`}
          >
            {t.analyticsTabComments} ({comments.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className={`flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'reports'
                ? 'bg-[#ef8606] text-white'
                : reports.length > 0
                  ? 'bg-red-50 text-red-700 hover:bg-red-100'
                  : 'text-[#666666] hover:bg-neutral-100'
            }`}
          >
            <Flag size={12} />
            <span>
              {t.analyticsTabReports} ({reports.length})
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {/* Privacy note */}
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-[#5c3d15]">
            {t.analyticsPrivacyNote}
          </div>

          {activeTab === 'overview' && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-white p-3.5 shadow-xs">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#777777]">
                    <Eye size={14} className="text-[#ef8606]" />
                    <span>{t.analyticsTotalVisits}</span>
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-[#231a0f]">
                    {visits.length}
                  </div>
                </div>

                <div className="rounded-xl bg-white p-3.5 shadow-xs">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#777777]">
                    <Users size={14} className="text-[#ef8606]" />
                    <span>{t.analyticsUniqueVisitors}</span>
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-[#231a0f]">
                    {stats.uniqueVisitors}
                  </div>
                </div>

                <div className="rounded-xl bg-white p-3.5 shadow-xs">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#777777]">
                    <UserCheck size={14} className="text-emerald-600" />
                    <span>{t.analyticsGoogleUsers}</span>
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-[#231a0f]">
                    {users.length}
                  </div>
                </div>

                <div className="rounded-xl bg-white p-3.5 shadow-xs">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#777777]">
                    <Smartphone size={14} className="text-[#ef8606]" />
                    <span>{t.analyticsDevices}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs font-bold text-[#231a0f]">
                    <span className="inline-flex items-center gap-1">
                      <Smartphone size={13} /> {stats.mobileCount}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Monitor size={13} /> {stats.desktopCount}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-white p-4 shadow-xs">
                <h3 className="mb-3 text-sm font-bold text-[#231a0f]">
                  {t.analyticsTopPlaces}
                </h3>
                {stats.topPlaces.length === 0 ? (
                  <p className="text-xs text-[#777777]">{t.analyticsNoData}</p>
                ) : (
                  <div className="space-y-2.5">
                    {stats.topPlaces.map((item) => (
                      <div key={item.placeId}>
                        <div className="mb-1 flex justify-between text-xs font-semibold text-[#333333]">
                          <span className="truncate pr-2">{item.name}</span>
                          <span className="text-[#ef8606]">{item.count}</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#f0ece6]">
                          <div
                            className="h-full rounded-full bg-[#ef8606]"
                            style={{
                              width: `${Math.round((item.count / stats.maxPlaceCount) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-white p-4 shadow-xs">
                <h3 className="mb-3 text-sm font-bold text-[#231a0f]">
                  {t.analyticsRecentVisits}
                </h3>
                {visits.length === 0 ? (
                  <p className="text-xs text-[#777777]">{t.analyticsNoData}</p>
                ) : (
                  <div className="divide-y divide-[#f2efe9]">
                    {visits.slice(0, 25).map((v) => {
                      const matchedPlace = v.placeId
                        ? places.find((p) => p.id === v.placeId)
                        : undefined;
                      const placeLabel = matchedPlace
                        ? getPlaceText(matchedPlace, lang).name
                        : v.screen;
                      const userEmail = v.uid ? usersByUid.get(v.uid)?.email : undefined;
                      return (
                        <div
                          key={v.id}
                          className="flex items-center justify-between gap-2 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[#231a0f]">
                              {v.visitorName}
                              {userEmail && (
                                <span className="ml-1.5 font-normal text-[#777777]">
                                  ({userEmail})
                                </span>
                              )}
                            </p>
                            <p className="truncate text-[#666666]">
                              {placeLabel} · {v.deviceType === 'mobile' ? 'Móvil' : 'PC'} ·{' '}
                              {v.lang.toUpperCase()}
                            </p>
                          </div>
                          <span className="shrink-0 text-[11px] text-[#888888]">
                            {formatDateTime(v.createdAtMs, lang)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'users' && (
            <div className="rounded-xl bg-white p-4 shadow-xs">
              <h3 className="mb-3 text-sm font-bold text-[#231a0f]">
                {t.analyticsIdentifiedVisitors}
              </h3>
              {users.length === 0 ? (
                <p className="text-xs text-[#777777]">{t.analyticsNoUsers}</p>
              ) : (
                <div className="divide-y divide-[#f2efe9]">
                  {users.map((u) => {
                    const lastPlace = u.lastPlaceId
                      ? places.find((p) => p.id === u.lastPlaceId)
                      : undefined;
                    return (
                      <div key={u.uid} className="flex items-center gap-3 py-3">
                        {u.photoURL ? (
                          <img
                            src={u.photoURL}
                            alt={u.displayName}
                            referrerPolicy="no-referrer"
                            className="h-10 w-10 shrink-0 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#ef8606]/15 font-bold text-[#ef8606]">
                            {u.displayName.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-[#231a0f]">
                            {u.displayName}
                          </p>
                          <p className="truncate text-xs text-[#555555]">{u.email}</p>
                          <p className="mt-0.5 text-[11px] text-[#888888]">
                            {u.visitCount} {t.analyticsSessions} ·{' '}
                            {u.deviceType === 'mobile' ? 'Móvil' : 'PC'}
                            {lastPlace ? ` · ${getPlaceText(lastPlace, lang).name}` : ''}
                          </p>
                        </div>
                        <span className="shrink-0 text-[11px] text-[#888888]">
                          {formatDateTime(u.lastSeenAtMs, lang)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'comments' && (
            <div className="rounded-xl bg-white p-4 shadow-xs">
              <h3 className="mb-3 text-sm font-bold text-[#231a0f]">
                {t.analyticsAllComments}
              </h3>
              {comments.length === 0 ? (
                <p className="text-xs text-[#777777]">{t.noCommentsYet}</p>
              ) : (
                <div className="divide-y divide-[#f2efe9]">
                  {comments.map((c) => {
                    const authorEmail = usersByUid.get(c.authorUid)?.email;
                    return (
                      <div key={c.id} className="py-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#231a0f]">
                              {c.authorName}
                              {authorEmail && (
                                <span className="ml-1.5 font-normal text-[#ef8606]">
                                  ({authorEmail})
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-[#888888]">
                              {c.placeName} · {formatDateTime(c.createdAtMs, lang)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteComment(c.id)}
                            aria-label={t.deleteComment}
                            className="rounded-full p-1.5 text-[#999999] hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#333333]">
                          {c.text}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="rounded-xl bg-white p-4 shadow-xs">
              <h3 className="mb-3 text-sm font-bold text-[#231a0f]">
                {t.analyticsTabReports}
              </h3>
              {reports.length === 0 ? (
                <p className="text-xs text-[#777777]">{t.analyticsNoReports}</p>
              ) : (
                <div className="divide-y divide-[#f2efe9]">
                  {reports.map((r) => (
                    <div key={r.id} className="py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700">
                          {r.reason}
                        </span>
                        <span className="text-[11px] text-[#888888]">
                          {formatDateTime(r.createdAtMs, lang)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-bold text-[#231a0f]">
                        {r.commentAuthorName} · <span className="font-normal text-[#666666]">{r.placeName}</span>
                      </p>
                      <p className="mt-1 rounded-lg bg-[#faf9f8] p-2 text-xs text-[#333333]">
                        {r.commentText}
                      </p>
                      <p className="mt-1 text-[11px] text-[#888888]">
                        Reportado por: {r.reporterName}
                      </p>
                      <div className="mt-2.5 flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDeleteReportedComment(r)}
                          className="rounded-full bg-red-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-red-700 cursor-pointer"
                        >
                          {t.deleteCommentAndReport}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDismissReport(r.id)}
                          className="rounded-full border border-[#dddddd] px-3 py-1 text-[11px] font-bold text-[#555555] hover:bg-neutral-100 cursor-pointer"
                        >
                          {t.dismissReport}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
