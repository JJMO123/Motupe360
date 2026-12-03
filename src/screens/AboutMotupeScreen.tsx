import {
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
  Sun,
  Utensils,
  WifiOff,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import React, { useEffect, useMemo, useState } from 'react';
import { SupportCreatorModal } from '../components/SupportCreatorModal';
import { useAuth } from '../context/AuthContext';
import { getCityById } from '../data/cities';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../firebase';
import { Language, uiText } from '../i18n/translations';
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

function daysUntilNextOccurrence(month: number, day: number): number {
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let target = new Date(now.getFullYear(), month - 1, day);
  if (target < todayMidnight) {
    target = new Date(now.getFullYear() + 1, month - 1, day);
  }
  const diffMs = target.getTime() - todayMidnight.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export const AboutMotupeScreen: React.FC<AboutMotupeScreenProps> = ({
  onExplore,
  onOpenAppQR,
  lang,
  activeCityId,
}) => {
  const t = uiText[lang];
  const activeCity = useMemo(() => getCityById(activeCityId), [activeCityId]);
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
    <div className="min-h-screen bg-[#FAF9F6] px-4 pt-5 pb-24 text-[#1C1917] sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Editorial Hero Card */}
        <section className="overflow-hidden rounded-2xl border border-[#E7E5E4] bg-white shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
          <div className="grid grid-cols-1 md:grid-cols-12">
            <div className="relative h-56 w-full md:col-span-6 md:h-auto md:min-h-[280px]">
              <img
                src={activeCity.heroImage}
                alt={cityDisplayTitle}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#1C1917]/85 via-[#1C1917]/30 to-transparent md:bg-gradient-to-tr md:from-[#1C1917]/55 md:via-transparent md:to-transparent" />
              {activeCity.heroCredit && (
                <span className="absolute top-3 left-3 rounded-md bg-[#1C1917]/60 px-2 py-0.5 text-[10px] font-medium text-white/85 backdrop-blur-xs">
                  {activeCity.heroCredit}
                </span>
              )}
              <div className="absolute right-4 bottom-4 left-4 text-white md:hidden">
                <p className="text-[11px] font-semibold tracking-wider text-[#FDBA74] uppercase">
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
                  <p className="text-xs font-bold tracking-wider text-[#EA580C] uppercase">
                    {lang === 'en' ? 'Cultural Travel Guide' : 'Guía Turística Cultural'}
                  </p>
                  <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-[#1C1917]">
                    {cityDisplayTitle}
                  </h1>
                </div>
                <p className="text-xs font-semibold text-[#1C1917] md:mt-1 md:text-sm">
                  {activeCity.heroSubtitle[lang]}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-[#57534E]">
                  {activeCity.intro[lang]}
                </p>
              </div>

              <div className="mt-5 grid grid-cols-3 divide-x divide-[#E7E5E4] border-t border-[#E7E5E4] pt-4 text-center">
                <div className="px-2">
                  <div className="text-base font-bold tabular-nums text-[#EA580C]">360°</div>
                  <div className="mt-0.5 text-[11px] font-semibold text-[#57534E]">
                    {statPlacesLabel}
                  </div>
                </div>
                <div className="px-2">
                  <div className="text-base font-bold tabular-nums text-[#1C1917]">
                    {lang === 'en' ? 'Guide' : 'Guía'}
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-[#57534E]">
                    {activeCity.statRoutes[lang]}
                  </div>
                </div>
                <div className="px-2">
                  <div className="text-base font-bold text-[#EA580C]">
                    {activeCity.department}
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-[#57534E]">
                    {activeCity.statDistance[lang]}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Festivities Calendar */}
        <section className="rounded-2xl border border-[#E7E5E4] bg-white p-5 shadow-[0_8px_24px_rgba(28,25,23,0.06)] sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#E7E5E4] pb-3">
            <div className="flex items-center gap-2">
              <CalendarDays size={19} className="text-[#F97316]" />
              <h2 className="font-display text-lg font-bold text-[#1C1917]">
                {lang === 'en'
                  ? `${activeCity.name} Festivities Calendar`
                  : `Calendario de Festividades · ${activeCity.name}`}
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sortedFestivities.map((ev, idx) => {
              const isNext = idx === 0;
              return (
                <div
                  key={ev.id}
                  className={`rounded-xl border p-4 ${
                    isNext
                      ? 'border-[#FDBA74] bg-[#FFF7ED]'
                      : 'border-[#E7E5E4] bg-[#FAF9F6]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#EA580C]">
                      {ev.dateLabel[lang]}
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        isNext ? 'text-[#1C1917]' : 'text-[#57534E]'
                      }`}
                    >
                      {isNext ? `${t.calendarNextPrefix} · ` : ''}
                      {formatCountdown(ev.daysUntil)}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold text-[#1C1917]">
                    {ev.title[lang]}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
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
              className="flex items-start gap-4 rounded-2xl border border-[#E7E5E4] bg-white p-5 shadow-[0_8px_24px_rgba(28,25,23,0.06)]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] text-[#F97316]">
                {card.icon}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-wider tabular-nums text-[#78716C]">
                  {card.num}.
                </p>
                <h2 className="font-display text-base font-bold text-[#1C1917]">
                  {card.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#57534E] sm:text-sm">
                  {card.text}
                </p>
              </div>
            </div>
          ))}
        </section>

        {/* Bottom Utility Split: Offline Mode + Credits / Share QR */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Offline Mode Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#E7E5E4] bg-white p-5 shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1C1917] text-[#F97316]">
                {offlineStatus.isComplete ? (
                  <CheckCircle2 size={20} className="text-[#F97316]" />
                ) : (
                  <WifiOff size={20} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-[#1C1917]">
                    {t.offlinePackTitle}
                  </h2>
                  <span className="rounded-full border border-[#FDBA74] bg-[#FFF7ED] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#EA580C]">
                    {offlineStatus.cachedCount}/{offlineStatus.totalPanoramas} 360°
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
                  {t.offlinePackDesc}
                </p>

                {packProgress && (
                  <div className="mt-3">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E7E5E4]">
                      <div
                        className="h-full bg-[#F97316] transition-all"
                        style={{
                          width: `${Math.round(
                            (packProgress.done / Math.max(1, packProgress.total)) * 100
                          )}%`,
                        }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] font-medium tabular-nums text-[#57534E]">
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
              className={`mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors cursor-pointer ${
                offlineStatus.isComplete
                  ? 'bg-[#1C1917] text-white hover:bg-[#292524]'
                  : 'bg-[#EA580C] text-white hover:bg-[#C2410C]'
              } disabled:opacity-60`}
            >
              {offlineStatus.isComplete ? (
                <>
                  <CheckCircle2 size={16} className="text-[#F97316]" />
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

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E7E5E4] pt-3">
              <div className="min-w-0">
                <span className="text-[11px] font-semibold tabular-nums text-[#78716C]">
                  {t.pwaVersionLabel} v{appVersion}
                </span>
                {checkStatus === 'up-to-date' && !needRefresh && (
                  <p className="text-[11px] font-semibold text-[#1C1917]">
                    {t.pwaUpToDate}
                  </p>
                )}
                {checkStatus === 'offline' && (
                  <p className="text-[11px] font-medium text-[#EA580C]">
                    {t.pwaUpdateOffline}
                  </p>
                )}
              </div>

              {needRefresh ? (
                <button
                  type="button"
                  disabled={checkStatus === 'updating'}
                  onClick={() => void applyUpdate()}
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-[#1C1917] px-3 text-xs font-semibold text-white hover:bg-[#292524] cursor-pointer"
                >
                  <RefreshCw
                    size={13}
                    className={checkStatus === 'updating' ? 'animate-spin text-[#F97316]' : 'text-[#F97316]'}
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
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg border border-[#E7E5E4] bg-[#FAF9F6] px-3 text-xs font-semibold text-[#1C1917] transition-colors hover:border-[#FDBA74] hover:bg-[#FFF7ED] disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw
                    size={13}
                    className={checking ? 'animate-spin text-[#F97316]' : 'text-[#F97316]'}
                  />
                  <span>{checking ? t.pwaCheckingUpdates : t.pwaCheckUpdates}</span>
                </button>
              )}
            </div>
          </div>

          {/* Credits, Contact & Suggest Spot Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#E7E5E4] bg-white p-5 shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
            <div className="flex items-start gap-3.5">
              <img
                src="/assets/logo_junior_mattos.png"
                alt="Junior Mattos"
                className="h-12 w-12 shrink-0 rounded-full border border-[#E7E5E4] object-cover"
              />
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-base font-bold text-[#1C1917]">
                  {t.aboutCreditsTitle}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
                  {t.aboutCreditsText}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSupportModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#FDBA74] bg-[#FFF7ED] px-3 py-1 text-[11px] font-bold text-[#EA580C] transition-colors hover:bg-[#FFEDD5] cursor-pointer"
                  >
                    <Coffee size={12} className="text-[#EA580C]" />
                    <span>{t.coffeeBtn}</span>
                  </button>
                  <a
                    href={`mailto:${ADMIN_EMAIL}?subject=${encodeURIComponent('Contacto Perú en 360°')}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E5E4] bg-[#FAF9F6] px-3 py-1 text-[11px] font-semibold text-[#1C1917] transition-colors hover:border-[#FDBA74] hover:bg-[#FFF7ED] hover:text-[#EA580C]"
                  >
                    <Mail size={12} className="text-[#F97316]" />
                    <span>{t.contactCreatorBtn}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setSuggestError(null);
                      setSuggestSuccess(false);
                      setShowSuggestModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E5E4] bg-[#FAF9F6] px-3 py-1 text-[11px] font-semibold text-[#1C1917] transition-colors hover:border-[#FDBA74] hover:bg-[#FFF7ED] hover:text-[#EA580C] cursor-pointer"
                  >
                    <MapPin size={12} className="text-[#F97316]" />
                    <span>{t.suggestSpotBtn}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={onExplore}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#C2410C] cursor-pointer"
              >
                <Compass size={16} />
                <span>{t.aboutExploreCTA}</span>
              </button>

              <button
                type="button"
                onClick={onOpenAppQR}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#FDBA74] bg-[#FFF7ED] px-4 text-xs font-semibold text-[#EA580C] transition-colors hover:bg-[#FFEDD5] cursor-pointer"
              >
                <QrCode size={16} />
                <span>{t.aboutAppQR}</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Suggest New 360° Spot Modal */}
      {showSuggestModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#1C1917]/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowSuggestModal(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-[#E7E5E4] bg-white p-5 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#1C1917]">
                  {t.suggestSpotTitle}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
                  {t.suggestSpotSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSuggestModal(false)}
                aria-label={t.closeLabel}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FAF9F6] text-[#57534E] hover:bg-[#FFF7ED] hover:text-[#1C1917] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {suggestSuccess ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-2xl border border-[#FDBA74] bg-[#FFF7ED] p-4 text-center">
                  <CheckCircle2 size={28} className="mx-auto text-[#EA580C]" />
                  <p className="mt-2 text-sm font-semibold text-[#1C1917]">
                    {t.suggestSuccess}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSuggestModal(false)}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#1C1917] text-sm font-semibold text-white hover:bg-[#292524] cursor-pointer"
                >
                  {t.gotIt}
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmitSuggestion(e)} className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1C1917]">
                    {t.suggestPlaceLabel}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={suggestPlaceName}
                    onChange={(e) => setSuggestPlaceName(e.target.value)}
                    placeholder={t.suggestPlacePlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#78716C] focus:border-[#F97316] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1C1917]">
                    {t.suggestSectorLabel}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={suggestSector}
                    onChange={(e) => setSuggestSector(e.target.value)}
                    placeholder={t.suggestSectorPlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#78716C] focus:border-[#F97316] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1C1917]">
                    {t.suggestReasonLabel}
                  </label>
                  <textarea
                    rows={3}
                    required
                    maxLength={400}
                    value={suggestReason}
                    onChange={(e) => setSuggestReason(e.target.value)}
                    placeholder={t.suggestReasonPlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#78716C] focus:border-[#F97316] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1C1917]">
                    {t.suggestYourNameLabel}
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={suggestAuthor}
                    onChange={(e) => setSuggestAuthor(e.target.value)}
                    placeholder={t.suggestYourNamePlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#78716C] focus:border-[#F97316] focus:bg-white focus:outline-none"
                  />
                </div>

                {suggestError && (
                  <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {suggestError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={suggestSubmitting}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-4 text-sm font-bold text-white transition-colors hover:bg-[#C2410C] disabled:opacity-60 cursor-pointer"
                >
                  <Send size={16} />
                  <span>{suggestSubmitting ? t.suggestSubmitting : t.suggestSubmitBtn}</span>
                </button>

                <a
                  href={suggestMailtoUrl}
                  className="flex min-h-[38px] w-full items-center justify-center gap-1.5 text-xs font-semibold text-[#57534E] hover:text-[#EA580C]"
                >
                  <Mail size={14} className="text-[#F97316]" />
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
