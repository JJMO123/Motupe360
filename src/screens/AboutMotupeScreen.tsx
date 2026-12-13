import {
  Bell,
  BellOff,
  Bus,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Coffee,
  Compass,
  Download,
  Mail,
  MapPin,
  QrCode,
  RefreshCw,
  Send,
  Smartphone,
  Sun,
  Utensils,
  WifiOff,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import React, { useEffect, useMemo, useState } from 'react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { SupportCreatorModal } from '../components/SupportCreatorModal';
import { useAuth } from '../context/AuthContext';
import { daysUntilNextOccurrence, getCityById, useAllCities } from '../data/cities';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../firebase';
import { Language, uiText } from '../i18n/translations';
import {
  isRunningInsideTWA,
  isValidHttpsApkUrl,
  useAndroidApkConfig,
} from '../utils/androidApk';
import { useAllPlaces } from '../utils/customPlaces';
import {
  downloadAllOfflineAssets,
  getOfflineAssetUrls,
  getOfflinePackStatus,
} from '../utils/offlineCache';
import { usePWAUpdate } from '../utils/pwaUpdates';

type AboutMotupeScreenProps = {
  onExplore: () => void;
  onOpenAppQR: () => void;
  lang: Language;
  activeCityId: string;
};

const FESTIVITY_ALERTS_KEY = 'peru360_festivity_alerts';

export const AboutMotupeScreen: React.FC<AboutMotupeScreenProps> = ({
  onExplore,
  onOpenAppQR,
  lang,
  activeCityId,
}) => {
  const t = uiText[lang];
  const allCities = useAllCities();
  const activeCity = useMemo(
    () => allCities.find((c) => c.id === activeCityId) ?? getCityById(activeCityId),
    [allCities, activeCityId]
  );
  const { allPlaces } = useAllPlaces();
  const cityPlacesCount = useMemo(
    () => allPlaces.filter((p) => (p.cityId || 'motupe') === activeCityId).length,
    [allPlaces, activeCityId]
  );

  const {
    needRefresh,
    checking,
    checkStatus,
    appVersion,
    checkForUpdates,
    applyUpdate,
  } = usePWAUpdate();
  const { user } = useAuth();
  const { config: apkConfig } = useAndroidApkConfig();
  const inTWA = isRunningInsideTWA();
  const hasApk = isValidHttpsApkUrl(apkConfig.apkUrl);
  const [offlineStatus, setOfflineStatus] = useState({
    cachedCount: 0,
    totalPanoramas: 11,
    isComplete: false,
  });
  const [isDownloadingPack, setIsDownloadingPack] = useState(false);
  const [packProgress, setPackProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [showSuggestModal, setShowSuggestModal] = useState(false);
  const [suggestPlaceName, setSuggestPlaceName] = useState('');
  const [suggestSector, setSuggestSector] = useState('');
  const [suggestReason, setSuggestReason] = useState('');
  const [suggestAuthor, setSuggestAuthor] = useState('');
  const [suggestSubmitting, setSuggestSubmitting] = useState(false);
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const [suggestSuccess, setSuggestSuccess] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(() => {
    try {
      return (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted' &&
        window.localStorage.getItem(FESTIVITY_ALERTS_KEY) === '1'
      );
    } catch {
      return false;
    }
  });
  const [alertDeniedHint, setAlertDeniedHint] = useState(false);

  const notificationsSupported = typeof window !== 'undefined' && 'Notification' in window;

  const handleToggleFestivityAlerts = async () => {
    if (!notificationsSupported) return;
    setAlertDeniedHint(false);
    if (alertsEnabled) {
      setAlertsEnabled(false);
      try {
        window.localStorage.setItem(FESTIVITY_ALERTS_KEY, '0');
      } catch {
        // ignore storage errors
      }
      return;
    }

    let permission = Notification.permission;
    if (permission === 'default') {
      try {
        permission = await Notification.requestPermission();
      } catch {
        permission = 'denied';
      }
    }

    if (permission === 'granted') {
      setAlertsEnabled(true);
      try {
        window.localStorage.setItem(FESTIVITY_ALERTS_KEY, '1');
      } catch {
        // ignore storage errors
      }
      const nextEv = sortedFestivities[0];
      if (nextEv) {
        try {
          new Notification(`${activeCity.name} · Perú en 360°`, {
            body: `${nextEv.title[lang]} (${formatCountdown(nextEv.daysUntil)})`,
            icon: '/assets/pwa-192.png',
          });
        } catch {
          // ignore notification constructor failures on restricted mobile webviews
        }
      }
    } else {
      setAlertDeniedHint(true);
    }
  };

  const handleSubmitSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = suggestPlaceName.trim().slice(0, 100);
    const cleanSector = suggestSector.trim().slice(0, 120);
    const cleanReason = suggestReason.trim().slice(0, 400);
    const cleanAuthor =
      (suggestAuthor.trim() || user?.displayName || `Visitante de ${activeCity.name}`).slice(0, 80);

    if (cleanName.length < 2 || cleanSector.length < 2 || cleanReason.length < 3) {
      setSuggestError(t.suggestErrorFields);
      return;
    }

    setSuggestError(null);
    setSuggestSubmitting(true);
    try {
      const suggestionId = `sug_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
      await setDoc(doc(db, 'place_suggestions', suggestionId), {
        placeName: cleanName,
        sector: `${activeCity.name} · ${cleanSector}`.slice(0, 120),
        reason: cleanReason,
        suggesterName: cleanAuthor,
        uid: user?.uid || '',
        deviceType: isMobile ? 'mobile' : 'desktop',
        createdAt: serverTimestamp(),
      });
      setSuggestSuccess(true);
      setSuggestPlaceName('');
      setSuggestSector('');
      setSuggestReason('');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, 'place_suggestions');
      } catch {
        setSuggestError(t.suggestErrorFields);
      }
    } finally {
      setSuggestSubmitting(false);
    }
  };

  const suggestMailtoUrl = useMemo(() => {
    const subject = encodeURIComponent(
      `Perú en 360° (${activeCity.name}) - Sugerencia de lugar${suggestPlaceName ? `: ${suggestPlaceName.trim()}` : ''}`
    );
    const body = encodeURIComponent(
      `Ciudad: ${activeCity.name}, ${activeCity.department}\nLugar sugerido: ${suggestPlaceName.trim()}\nSector / referencia: ${suggestSector.trim()}\nDetalles: ${suggestReason.trim()}`
    );
    return `mailto:${ADMIN_EMAIL}?subject=${subject}&body=${body}`;
  }, [activeCity.name, activeCity.department, suggestPlaceName, suggestSector, suggestReason]);

  useEffect(() => {
    void getOfflinePackStatus().then(setOfflineStatus);
  }, []);

  const handleDownloadOfflinePack = async () => {
    if (isDownloadingPack) return;
    setIsDownloadingPack(true);
    setPackProgress({ done: 0, total: getOfflineAssetUrls().length });
    try {
      await downloadAllOfflineAssets((done, total) => {
        setPackProgress({ done, total });
      });
      setOfflineStatus(await getOfflinePackStatus());
    } finally {
      setIsDownloadingPack(false);
      setPackProgress(null);
    }
  };

  const sortedFestivities = useMemo(() => {
    return activeCity.events
      .map((ev) => ({
        ...ev,
        daysUntil: daysUntilNextOccurrence(ev.month, ev.day),
      }))
      .sort((a, b) => a.daysUntil - b.daysUntil);
  }, [activeCity.events]);

  const formatCountdown = (days: number) => {
    if (days === 0) return t.calendarToday;
    if (days === 1) return t.calendarTomorrow;
    return `${t.calendarDaysLeftPrefix} ${days} ${t.calendarDaysLeftSuffix}`;
  };

  const guideCards = [
    {
      num: '01',
      title: activeCity.transitTitle[lang],
      text: activeCity.transitText[lang],
      icon: <Bus size={19} />,
    },
    {
      num: '02',
      title: activeCity.festivitiesTitle[lang],
      text: activeCity.festivitiesText[lang],
      icon: <Calendar size={19} />,
    },
    {
      num: '03',
      title: activeCity.climateTitle[lang],
      text: activeCity.climateText[lang],
      icon: <Sun size={19} />,
    },
    {
      num: '04',
      title: activeCity.foodTitle[lang],
      text: activeCity.foodText[lang],
      icon: <Utensils size={19} />,
    },
  ];

  const cityDisplayTitle = `${activeCity.name}, ${activeCity.department}`;
  const statPlacesLabel =
    cityPlacesCount > 0
      ? `${cityPlacesCount} ${lang === 'en' ? '360° views' : 'vistas 360°'}`
      : activeCity.statPlacesFallback[lang];

  return (
    <div className="min-h-screen bg-[#F7F6F2] px-4 pt-5 pb-24 text-[#161517] dark:bg-[#161517] dark:text-[#F7F6F2] sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Editorial Hero Card */}
        <section className="overflow-hidden rounded-2xl border border-[#E2DFE7] bg-white shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_12px_32px_rgba(0,0,0,0.4)]">
          <div className="grid grid-cols-1 md:grid-cols-12">
            <div className="relative h-56 w-full md:col-span-6 md:h-auto md:min-h-[280px]">
              <img
                src={activeCity.heroImage}
                alt={cityDisplayTitle}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#161517]/90 via-[#161517]/35 to-transparent md:bg-gradient-to-tr md:from-[#161517]/65 md:via-transparent md:to-transparent" />
              {activeCity.heroCredit && (
                <span className="absolute top-3 left-3 rounded-md bg-[#161517]/75 px-2 py-0.5 text-[10px] font-medium text-white/85 backdrop-blur-xs">
                  {activeCity.heroCredit}
                </span>
              )}
              <div className="absolute right-4 bottom-4 left-4 text-white md:hidden">
                <p className="text-[11px] font-semibold tracking-wider text-[#f3cf1f] uppercase">
                  {lang === 'en' ? 'Cultural Travel Guide' : 'Guía Turística Cultural'}
                </p>
                <h1 className="font-display mt-0.5 text-2xl font-bold">
                  {cityDisplayTitle}
                </h1>
              </div>
            </div>

            <div className="flex flex-col justify-between p-5 sm:p-6 md:col-span-6">
              <div>
                <div className="hidden md:block">
                  <p className="text-xs font-bold tracking-wider text-[#D92D4C] dark:text-[#f3cf1f] uppercase">
                    {lang === 'en' ? 'Cultural Travel Guide' : 'Guía Turística Cultural'}
                  </p>
                  <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-[#161517] dark:text-[#F7F6F2]">
                    {cityDisplayTitle}
                  </h1>
                </div>
                <p className="text-xs font-semibold text-[#161517] dark:text-[#F7F6F2] md:mt-1 md:text-sm">
                  {activeCity.heroSubtitle[lang]}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                  {activeCity.intro[lang]}
                </p>
              </div>

              <div className="mt-5 grid grid-cols-3 divide-x divide-[#ECE8F0] border-t border-[#ECE8F0] pt-4 text-center dark:divide-[#2A2830] dark:border-[#2A2830]">
                <div className="px-2">
                  <div className="text-base font-bold tabular-nums text-[#9E7B00] dark:text-[#f3cf1f]">
                    360°
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                    {statPlacesLabel}
                  </div>
                </div>
                <div className="px-2">
                  <div className="text-base font-bold tabular-nums text-[#161517] dark:text-[#F7F6F2]">
                    {lang === 'en' ? 'Guide' : 'Guía'}
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                    {activeCity.statRoutes[lang]}
                  </div>
                </div>
                <div className="px-2">
                  <div className="text-base font-bold text-[#D92D4C] dark:text-[#FF7A4D]">
                    {activeCity.department}
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                    {activeCity.statDistance[lang]}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Festivities Calendar */}
        <section className="rounded-2xl border border-[#E2DFE7] bg-white p-5 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)] sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#ECE8F0] pb-3 dark:border-[#2A2830]">
            <div className="flex items-center gap-2">
              <CalendarDays size={19} className="text-[#FF5412] dark:text-[#f3cf1f]" />
              <h2 className="font-display text-lg font-bold text-[#161517] dark:text-[#F7F6F2]">
                {lang === 'en'
                  ? `${activeCity.name} Festivities Calendar`
                  : `Calendario de Festividades · ${activeCity.name}`}
              </h2>
            </div>

            {notificationsSupported && (
              <button
                type="button"
                onClick={() => void handleToggleFestivityAlerts()}
                aria-pressed={alertsEnabled}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer ${
                  alertsEnabled
                    ? 'border-[#E5BD0F] bg-[#f3cf1f] text-[#161517]'
                    : 'border-[#E2DFE7] bg-[#EFECE6] text-[#161517] hover:border-[#FF5412]/50 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60'
                }`}
              >
                {alertsEnabled ? (
                  <Bell size={13} className="text-[#161517]" />
                ) : (
                  <BellOff size={13} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                )}
                <span>{alertsEnabled ? t.festivityAlertsOn : t.festivityAlertsOff}</span>
              </button>
            )}
          </div>

          {alertDeniedHint && (
            <p className="mb-3 rounded-xl border border-[#FF5412]/40 bg-[#FFEBE8] px-3 py-2 text-xs font-medium text-[#B32812] dark:bg-[#FF5412]/10 dark:text-[#FFD0BE]">
              {t.festivityAlertsDenied}
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sortedFestivities.map((ev, idx) => {
              const isNext = idx === 0;
              return (
                <div
                  key={ev.id}
                  className={`rounded-xl border p-4 ${
                    isNext
                      ? 'border-[#E5BD0F] bg-[#FFF7DF] dark:border-[#f3cf1f]/60 dark:bg-[#f3cf1f]/10'
                      : 'border-[#E2DFE7] bg-[#F7F6F2] dark:border-[#34313A] dark:bg-[#28262C]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#9E7B00] dark:text-[#f3cf1f]">
                      {ev.dateLabel[lang]}
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        isNext
                          ? 'text-[#161517] dark:text-[#F7F6F2]'
                          : 'text-[#4A4752] dark:text-[#C6C2CE]'
                      }`}
                    >
                      {isNext ? `${t.calendarNextPrefix} · ` : ''}
                      {formatCountdown(ev.daysUntil)}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                    {ev.title[lang]}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                    {ev.detail[lang]}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Informative Guide Grid (01 - 04) */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {guideCards.map((card) => (
            <div
              key={card.num}
              className="flex items-start gap-4 rounded-2xl border border-[#E2DFE7] bg-white p-5 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5BD0F] bg-[#FFF7DF] text-[#9E7B00] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#f3cf1f]">
                {card.icon}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-wider tabular-nums text-[#6F6A7A] dark:text-[#948F9E]">
                  {card.num}.
                </p>
                <h2 className="font-display text-base font-bold text-[#161517] dark:text-[#F7F6F2]">
                  {card.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE] sm:text-sm">
                  {card.text}
                </p>
              </div>
            </div>
          ))}
        </section>

        {/* Bottom Utility Split: Offline Mode + Credits / Share QR */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Offline Mode Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#E2DFE7] bg-white p-5 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2DFE7] bg-[#EFECE6] text-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#f3cf1f]">
                {offlineStatus.isComplete ? (
                  <CheckCircle2 size={20} className="text-emerald-600 dark:text-[#f3cf1f]" />
                ) : (
                  <WifiOff size={20} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-[#161517] dark:text-[#F7F6F2]">
                    {t.offlinePackTitle}
                  </h2>
                  <span className="rounded-full border border-[#E5BD0F] bg-[#FFF7DF] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#785C00] dark:border-[#f3cf1f]/40 dark:bg-[#f3cf1f]/15 dark:text-[#f3cf1f]">
                    {offlineStatus.cachedCount}/{offlineStatus.totalPanoramas} 360°
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                  {t.offlinePackDesc}
                </p>

                {packProgress && (
                  <div className="mt-3">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFECE6] dark:bg-[#28262C]">
                      <div
                        className="h-full bg-gradient-to-r from-[#FF5412] via-[#F42B6E] to-[#f3cf1f] transition-all"
                        style={{
                          width: `${Math.round(
                            (packProgress.done / Math.max(1, packProgress.total)) * 100
                          )}%`,
                        }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] font-medium tabular-nums text-[#4A4752] dark:text-[#C6C2CE]">
                      {packProgress.done} / {packProgress.total} {t.offlinePackProgress}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={isDownloadingPack}
              onClick={() => void handleDownloadOfflinePack()}
              className={`mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold transition-all cursor-pointer ${
                offlineStatus.isComplete
                  ? 'border border-[#E5BD0F] bg-[#FFF7DF] text-[#785C00] hover:bg-[#f3cf1f] hover:text-[#161517] dark:border-[#f3cf1f]/50 dark:bg-[#28262C] dark:text-[#f3cf1f] dark:hover:bg-[#34313A]'
                  : 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white shadow-[0_6px_18px_rgba(244,43,110,0.28)] hover:brightness-110'
              } disabled:opacity-60`}
            >
              {offlineStatus.isComplete ? (
                <>
                  <CheckCircle2 size={16} className="text-emerald-600 dark:text-[#f3cf1f]" />
                  <span>{t.offlinePackReady}</span>
                </>
              ) : (
                <>
                  <Download size={16} />
                  <span>
                    {isDownloadingPack
                      ? t.offlinePackDownloading
                      : t.offlinePackButton}
                  </span>
                </>
              )}
            </button>

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#ECE8F0] pt-3 dark:border-[#2A2830]">
              <div className="min-w-0">
                <span className="text-[11px] font-semibold tabular-nums text-[#6F6A7A] dark:text-[#948F9E]">
                  {t.pwaVersionLabel} v{appVersion}
                </span>
                {checkStatus === 'up-to-date' && !needRefresh && (
                  <p className="text-[11px] font-semibold text-[#161517] dark:text-[#F7F6F2]">
                    {t.pwaUpToDate}
                  </p>
                )}
                {checkStatus === 'offline' && (
                  <p className="text-[11px] font-medium text-[#9E7B00] dark:text-[#f3cf1f]">
                    {t.pwaUpdateOffline}
                  </p>
                )}
              </div>

              {needRefresh ? (
                <button
                  type="button"
                  disabled={checkStatus === 'updating'}
                  onClick={() => void applyUpdate()}
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-[#f3cf1f] px-3 text-xs font-bold text-[#161517] hover:bg-[#DFBC12] cursor-pointer"
                >
                  <RefreshCw
                    size={13}
                    className={checkStatus === 'updating' ? 'animate-spin text-[#161517]' : 'text-[#161517]'}
                  />
                  <span>
                    {checkStatus === 'updating' ? t.pwaUpdateUpdating : t.pwaUpdateNow}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={checking}
                  onClick={() => void checkForUpdates()}
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg border border-[#E2DFE7] bg-[#EFECE6] px-3 text-xs font-semibold text-[#161517] transition-colors hover:border-[#FF5412]/50 disabled:opacity-60 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                >
                  <RefreshCw
                    size={13}
                    className={
                      checking
                        ? 'animate-spin text-[#FF5412] dark:text-[#f3cf1f]'
                        : 'text-[#FF5412] dark:text-[#f3cf1f]'
                    }
                  />
                  <span>{checking ? t.pwaCheckingUpdates : t.pwaCheckUpdates}</span>
                </button>
              )}
            </div>
          </div>

          {/* Credits, Contact & Suggest Spot Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#E2DFE7] bg-white p-5 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
            <div className="flex items-start gap-3.5">
              <img
                src="/assets/logo_junior_mattos.png"
                alt="Junior Mattos"
                className="h-12 w-12 shrink-0 rounded-full border border-[#E2DFE7] bg-white object-cover dark:border-[#34313A]"
              />
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-base font-bold text-[#161517] dark:text-[#F7F6F2]">
                  {t.aboutCreditsTitle}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                  {t.aboutCreditsText}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSupportModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#f3cf1f] px-3 py-1 text-[11px] font-bold text-[#161517] transition-colors hover:bg-[#DFBC12] cursor-pointer"
                  >
                    <Coffee size={12} className="text-[#161517]" />
                    <span>{t.coffeeBtn}</span>
                  </button>
                  <a
                    href={`mailto:${ADMIN_EMAIL}?subject=${encodeURIComponent('Contacto Perú en 360°')}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-3 py-1 text-[11px] font-semibold text-[#161517] transition-colors hover:border-[#FF5412]/50 hover:text-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#f3cf1f]"
                  >
                    <Mail size={12} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                    <span>{t.contactCreatorBtn}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setSuggestError(null);
                      setSuggestSuccess(false);
                      setShowSuggestModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-3 py-1 text-[11px] font-semibold text-[#161517] transition-colors hover:border-[#FF5412]/50 hover:text-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#f3cf1f] cursor-pointer"
                  >
                    <MapPin size={12} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                    <span>{t.suggestSpotBtn}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={onExplore}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-xs font-bold text-white shadow-[0_6px_18px_rgba(244,43,110,0.28)] transition-all hover:brightness-110 cursor-pointer"
              >
                <Compass size={16} />
                <span>{t.aboutExploreCTA}</span>
              </button>

              <button
                type="button"
                onClick={onOpenAppQR}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-4 text-xs font-semibold text-[#161517] transition-colors hover:border-[#FF5412]/50 hover:text-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#f3cf1f] cursor-pointer"
              >
                <QrCode size={16} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                <span>{t.aboutAppQR}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Mobile App & Android 17 APK Card */}
        {!inTWA && (
          <section className="rounded-2xl border border-[#E2DFE7] bg-white p-5 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5BD0F] bg-[#FFF7DF] text-[#9E7B00] dark:border-[#f3cf1f]/40 dark:bg-[#28262C] dark:text-[#f3cf1f]">
                  <Smartphone size={20} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-base font-bold text-[#161517] dark:text-[#F7F6F2]">
                      {t.androidInstallCardTitle}
                    </h2>
                    <span className="rounded-md bg-[#EFECE6] px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#4A4752] dark:bg-[#28262C] dark:text-[#f3cf1f]">
                      Android {apkConfig.minAndroidSdk === 24 ? '7' : apkConfig.minAndroidSdk}–17 · v{apkConfig.versionName}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                    {t.androidInstallCardDesc}
                  </p>
                </div>
              </div>

              <div className="flex w-full shrink-0 flex-col gap-2 sm:w-64">
                <PWAInstallButton variant="full" lang={lang} />
                {hasApk && (
                  <a
                    href={apkConfig.apkUrl}
                    download
                    rel="noopener noreferrer"
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E5BD0F] bg-[#FFF7DF] px-4 text-xs font-bold text-[#161517] transition-colors hover:bg-[#f3cf1f] dark:border-[#f3cf1f]/45 dark:bg-[#28262C] dark:text-[#f3cf1f] dark:hover:bg-[#34313A]"
                  >
                    <Download size={15} />
                    <span>{t.downloadApkBtn}</span>
                  </a>
                )}
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Suggest New 360° Spot Modal */}
      {showSuggestModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#161517]/65 p-3 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowSuggestModal(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-[#E2DFE7] bg-white p-5 shadow-2xl dark:border-[#34313A] dark:bg-[#1F1E22] sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#161517] dark:text-[#F7F6F2]">
                  {t.suggestSpotTitle}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                  {t.suggestSpotSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSuggestModal(false)}
                aria-label={t.closeLabel}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E2DFE7] bg-[#EFECE6] text-[#4A4752] hover:text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:text-[#F7F6F2] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {suggestSuccess ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl border border-[#E5BD0F] bg-[#FFF7DF] p-4 text-center dark:border-[#f3cf1f]/40 dark:bg-[#f3cf1f]/10">
                  <CheckCircle2 size={28} className="mx-auto text-[#9E7B00] dark:text-[#f3cf1f]" />
                  <p className="mt-2 text-sm font-semibold text-[#161517] dark:text-[#F7F6F2]">
                    {t.suggestSuccess}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSuggestModal(false)}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#f3cf1f] text-sm font-bold text-[#161517] hover:bg-[#DFBC12] cursor-pointer"
                >
                  {t.gotIt}
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmitSuggestion(e)} className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
                    {t.suggestPlaceLabel}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={suggestPlaceName}
                    onChange={(e) => setSuggestPlaceName(e.target.value)}
                    placeholder={t.suggestPlacePlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-sm text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
                    {t.suggestSectorLabel}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={suggestSector}
                    onChange={(e) => setSuggestSector(e.target.value)}
                    placeholder={t.suggestSectorPlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-sm text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
                    {t.suggestReasonLabel}
                  </label>
                  <textarea
                    rows={3}
                    required
                    maxLength={400}
                    value={suggestReason}
                    onChange={(e) => setSuggestReason(e.target.value)}
                    placeholder={t.suggestReasonPlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-sm text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
                    {t.suggestYourNameLabel}
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={suggestAuthor}
                    onChange={(e) => setSuggestAuthor(e.target.value)}
                    placeholder={t.suggestYourNamePlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-sm text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                  />
                </div>

                {suggestError && (
                  <p className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-500/40 dark:bg-red-950/60 dark:text-red-300">
                    {suggestError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={suggestSubmitting}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-sm font-bold text-white shadow-[0_6px_18px_rgba(244,43,110,0.28)] transition-all hover:brightness-110 disabled:opacity-60 cursor-pointer"
                >
                  <Send size={16} />
                  <span>{suggestSubmitting ? t.suggestSubmitting : t.suggestSubmitBtn}</span>
                </button>

                <a
                  href={suggestMailtoUrl}
                  className="flex min-h-[38px] w-full items-center justify-center gap-1.5 text-xs font-semibold text-[#4A4752] hover:text-[#FF5412] dark:text-[#C6C2CE] dark:hover:text-[#f3cf1f]"
                >
                  <Mail size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                  <span>{t.suggestEmailAlt}</span>
                </a>
              </form>
            )}
          </div>
        </div>
      )}

      <SupportCreatorModal
        isOpen={showSupportModal}
        onClose={() => setShowSupportModal(false)}
        lang={lang}
      />
    </div>
  );
};
