import {
  Bus,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Compass,
  Download,
  QrCode,
  RefreshCw,
  Sun,
  Utensils,
  WifiOff,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { Language, uiText } from '../i18n/translations';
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
};

type MotupeEvent = {
  id: string;
  month: number; // 1-12
  day: number;
  dateLabel: { es: string; en: string };
  title: { es: string; en: string };
  detail: { es: string; en: string };
};

const MOTUPE_FESTIVITIES: MotupeEvent[] = [
  {
    id: 'feb-cruz',
    month: 2,
    day: 5,
    dateLabel: { es: '2 – 14 de febrero · Central: 5 feb', en: 'Feb 2 – 14 · Main: Feb 5' },
    title: {
      es: 'Festividad de Medio Año – Cruz de Motupe',
      en: 'Mid-Year Feast – Cross of Motupe',
    },
    detail: {
      es: 'Peregrinación al cerro Chalpón, misas, ferias y música tradicional.',
      en: 'Pilgrimage up Chalpón Hill, masses, local fairs, and traditional bands.',
    },
  },
  {
    id: 'semana-santa',
    month: 4,
    day: 5,
    dateLabel: { es: 'Marzo / Abril · Semana Santa', en: 'March / April · Holy Week' },
    title: {
      es: 'Semana Santa y Vía Crucis en Chalpón',
      en: 'Holy Week & Chalpón Pilgrimage',
    },
    detail: {
      es: 'Recorridos religiosos desde la Iglesia San Julián hacia los miradores.',
      en: 'Religious processions from San Julián Church toward surrounding viewpoints.',
    },
  },
  {
    id: 'aug-cruz',
    month: 8,
    day: 5,
    dateLabel: { es: '2 – 14 de agosto · Central: 5 ago', en: 'Aug 2 – 14 · Main: Aug 5' },
    title: {
      es: 'Festividad Central de la Santísima Cruz de Motupe',
      en: 'Main Feast of the Holy Cross of Motupe',
    },
    detail: {
      es: 'La celebración más importante del año: bajada desde Chalpón, procesiones y feria patronal.',
      en: 'The biggest annual celebration: descent from Chalpón, processions, and town fair.',
    },
  },
  {
    id: 'oct-aniv',
    month: 10,
    day: 11,
    dateLabel: { es: 'Septiembre / Octubre', en: 'September / October' },
    title: {
      es: 'Aniversario y Feria Cultural del Valle',
      en: 'Anniversary & Valley Cultural Fair',
    },
    detail: {
      es: 'Actividades cívicas, danza marinera, gastronomía y turismo rural.',
      en: 'Civic festivities, marinera dance, local food, and valley tourism.',
    },
  },
];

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
}) => {
  const t = uiText[lang];
  const {
    needRefresh,
    checking,
    checkStatus,
    appVersion,
    checkForUpdates,
    applyUpdate,
  } = usePWAUpdate();
  const [offlineStatus, setOfflineStatus] = useState({
    cachedCount: 0,
    totalPanoramas: 11,
    isComplete: false,
  });
  const [isDownloadingPack, setIsDownloadingPack] = useState(false);
  const [packProgress, setPackProgress] = useState<{ done: number; total: number } | null>(
    null
  );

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
    return MOTUPE_FESTIVITIES.map((ev) => ({
      ...ev,
      daysUntil: daysUntilNextOccurrence(ev.month, ev.day),
    })).sort((a, b) => a.daysUntil - b.daysUntil);
  }, []);

  const formatCountdown = (days: number) => {
    if (days === 0) return t.calendarToday;
    if (days === 1) return t.calendarTomorrow;
    return `${t.calendarDaysLeftPrefix} ${days} ${t.calendarDaysLeftSuffix}`;
  };

  const guideCards = [
    {
      num: '01',
      title: t.aboutTransitTitle,
      text: t.aboutTransitText,
      icon: <Bus size={19} />,
    },
    {
      num: '02',
      title: t.aboutFestivitiesTitle,
      text: t.aboutFestivitiesText,
      icon: <Calendar size={19} />,
    },
    {
      num: '03',
      title: t.aboutClimateTitle,
      text: t.aboutClimateText,
      icon: <Sun size={19} />,
    },
    {
      num: '04',
      title: t.aboutFoodTitle,
      text: t.aboutFoodText,
      icon: <Utensils size={19} />,
    },
  ];

  return (
    <div className="min-h-screen bg-[#f6f7f9] px-4 pt-5 pb-24 text-[#111318] transition-colors sm:px-6 dark:bg-[#0b0d11] dark:text-[#f3f4f6]">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Editorial Hero Card */}
        <section className="overflow-hidden rounded-2xl border border-[#e4e7ec] bg-white dark:border-[#242a36] dark:bg-[#141820]">
          <div className="grid grid-cols-1 md:grid-cols-12">
            <div className="relative h-56 w-full md:col-span-6 md:h-auto md:min-h-[280px]">
              <img
                src="/assets/thumbnails/plaza_frontis_iglesia.png"
                alt={t.aboutTitle}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent md:hidden" />
              <div className="absolute right-4 bottom-4 left-4 text-white md:hidden">
                <p className="text-[11px] font-semibold tracking-wider text-[#2dd4bf] uppercase">
                  Guía Turística Cultural
                </p>
                <h1 className="font-display mt-0.5 text-2xl font-semibold">
                  {t.aboutTitle}
                </h1>
              </div>
            </div>

            <div className="flex flex-col justify-between p-5 sm:p-6 md:col-span-6">
              <div>
                <div className="hidden md:block">
                  <p className="text-xs font-semibold tracking-wider text-[#0d9488] uppercase dark:text-[#2dd4bf]">
                    Guía Turística Cultural
                  </p>
                  <h1 className="font-display mt-1 text-3xl font-semibold tracking-tight text-[#111318] dark:text-white">
                    {t.aboutTitle}
                  </h1>
                </div>
                <p className="text-xs font-semibold text-[#ef8606] md:mt-1 md:text-sm">
                  {t.aboutHeroSubtitle}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-[#374151] dark:text-[#cbd5e1]">
                  {t.aboutIntro}
                </p>
              </div>

              <div className="mt-5 grid grid-cols-3 divide-x divide-[#e4e7ec] border-t border-[#e4e7ec] pt-4 text-center dark:divide-[#242a36] dark:border-[#242a36]">
                <div className="px-2">
                  <div className="text-base font-bold tabular-nums text-[#ef8606]">360°</div>
                  <div className="mt-0.5 text-[11px] font-semibold text-[#111318] dark:text-[#e5e7eb]">
                    {t.aboutStatPlaces}
                  </div>
                </div>
                <div className="px-2">
                  <div className="text-base font-bold tabular-nums text-[#0d9488] dark:text-[#2dd4bf]">1 Día</div>
                  <div className="mt-0.5 text-[11px] font-semibold text-[#111318] dark:text-[#e5e7eb]">
                    {t.aboutStatRoutes}
                  </div>
                </div>
                <div className="px-2">
                  <div className="text-base font-bold tabular-nums text-[#ef8606]">79 km</div>
                  <div className="mt-0.5 text-[11px] font-semibold text-[#111318] dark:text-[#e5e7eb]">
                    {t.aboutStatDrive}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Festivities Calendar */}
        <section className="rounded-2xl border border-[#e4e7ec] bg-white p-5 sm:p-6 dark:border-[#242a36] dark:bg-[#141820]">
          <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#eef0f4] pb-3 dark:border-[#242a36]">
            <div className="flex items-center gap-2">
              <CalendarDays size={19} className="text-[#ef8606]" />
              <h2 className="font-display text-lg font-semibold text-[#111318] dark:text-white">
                {t.calendarTitle}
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
                      ? 'border-[#ef8606]/50 bg-[#fff7ed] dark:border-[#ef8606]/45 dark:bg-[#ef8606]/10'
                      : 'border-[#e4e7ec] bg-[#f8f9fb] dark:border-[#242a36] dark:bg-[#1a1f2a]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#ef8606]">
                      {ev.dateLabel[lang]}
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        isNext ? 'text-[#0d9488] dark:text-[#2dd4bf]' : 'text-[#4b5563] dark:text-[#9ca3af]'
                      }`}
                    >
                      {isNext ? `${t.calendarNextPrefix} · ` : ''}
                      {formatCountdown(ev.daysUntil)}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold text-[#111318] dark:text-white">
                    {ev.title[lang]}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#4b5563] dark:text-[#cbd5e1]">
                    {ev.detail[lang]}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Informative Guide Grid (01 - 04) */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {guideCards.map((card, index) => {
            const isTeal = index % 2 === 1;
            return (
              <div
                key={card.num}
                className="flex items-start gap-4 rounded-2xl border border-[#e4e7ec] bg-white p-5 dark:border-[#242a36] dark:bg-[#141820]"
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    isTeal
                      ? 'bg-[#e6f7f5] text-[#0d9488] dark:bg-[#0d9488]/20 dark:text-[#2dd4bf]'
                      : 'bg-[#fff3e3] text-[#ef8606] dark:bg-[#ef8606]/20 dark:text-[#fb923c]'
                  }`}
                >
                  {card.icon}
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold tracking-wider text-[#6b7280] dark:text-[#9ca3af]">
                    {card.num}.
                  </p>
                  <h2 className="font-display text-base font-semibold text-[#111318] dark:text-white">
                    {card.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#4b5563] sm:text-sm dark:text-[#cbd5e1]">
                    {card.text}
                  </p>
                </div>
              </div>
            );
          })}
        </section>

        {/* Bottom Utility Split: Offline Mode + Credits / Share QR */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Offline Mode Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#e4e7ec] bg-white p-5 dark:border-[#242a36] dark:bg-[#141820]">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e6f7f5] text-[#0d9488] dark:bg-[#0d9488]/20 dark:text-[#2dd4bf]">
                {offlineStatus.isComplete ? (
                  <CheckCircle2 size={20} className="text-[#0d9488] dark:text-[#2dd4bf]" />
                ) : (
                  <WifiOff size={20} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-semibold text-[#111318] dark:text-white">
                    {t.offlinePackTitle}
                  </h2>
                  <span className="text-xs font-bold tabular-nums text-[#ef8606]">
                    {offlineStatus.cachedCount}/{offlineStatus.totalPanoramas} 360°
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#4b5563] dark:text-[#cbd5e1]">
                  {t.offlinePackDesc}
                </p>

                {packProgress && (
                  <div className="mt-3">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#eef0f4] dark:bg-[#242a36]">
                      <div
                        className="h-full bg-[#0d9488] transition-all"
                        style={{
                          width: `${Math.round(
                            (packProgress.done / Math.max(1, packProgress.total)) * 100
                          )}%`,
                        }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] font-medium tabular-nums text-[#4b5563] dark:text-[#9ca3af]">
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
                  ? 'bg-[#0d9488] text-white hover:bg-[#0f766e]'
                  : 'bg-[#ef8606] text-white hover:bg-[#d97704]'
              } disabled:opacity-60`}
            >
              {offlineStatus.isComplete ? (
                <>
                  <CheckCircle2 size={16} />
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

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#eef0f4] pt-3 dark:border-[#242a36]">
              <div className="min-w-0">
                <span className="text-[11px] font-semibold text-[#6b7280] dark:text-[#9ca3af]">
                  {t.pwaVersionLabel} v{appVersion}
                </span>
                {checkStatus === 'up-to-date' && !needRefresh && (
                  <p className="text-[11px] font-medium text-[#0d9488] dark:text-[#2dd4bf]">
                    {t.pwaUpToDate}
                  </p>
                )}
                {checkStatus === 'offline' && (
                  <p className="text-[11px] font-medium text-[#ef8606]">
                    {t.pwaUpdateOffline}
                  </p>
                )}
              </div>

              {needRefresh ? (
                <button
                  type="button"
                  disabled={checkStatus === 'updating'}
                  onClick={() => void applyUpdate()}
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-[#111318] px-3 text-xs font-semibold text-white hover:bg-[#222733] dark:bg-[#ef8606] dark:hover:bg-[#d97704] cursor-pointer"
                >
                  <RefreshCw
                    size={13}
                    className={checkStatus === 'updating' ? 'animate-spin text-[#ef8606] dark:text-white' : 'text-[#ef8606] dark:text-white'}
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
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg border border-[#e4e7ec] bg-[#f6f7f9] px-3 text-xs font-semibold text-[#111318] transition-colors hover:bg-[#ebedf2] disabled:opacity-60 dark:border-[#242a36] dark:bg-[#1b202b] dark:text-white dark:hover:bg-[#242a38] cursor-pointer"
                >
                  <RefreshCw
                    size={13}
                    className={checking ? 'animate-spin text-[#0d9488]' : 'text-[#0d9488] dark:text-[#2dd4bf]'}
                  />
                  <span>{checking ? t.pwaCheckingUpdates : t.pwaCheckUpdates}</span>
                </button>
              )}
            </div>
          </div>

          {/* Credits & QR Diffusion Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#e4e7ec] bg-white p-5 dark:border-[#242a36] dark:bg-[#141820]">
            <div className="flex items-center gap-3.5">
              <img
                src="/assets/logo_junior_mattos.png"
                alt="Junior Mattos"
                className="h-12 w-12 shrink-0 rounded-full border border-[#e4e7ec] object-cover dark:border-[#2a3140]"
              />
              <div>
                <h2 className="font-display text-base font-semibold text-[#111318] dark:text-white">
                  {t.aboutCreditsTitle}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#4b5563] dark:text-[#cbd5e1]">
                  {t.aboutCreditsText}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={onExplore}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#111318] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#222733] dark:bg-[#ef8606] dark:hover:bg-[#d97704] cursor-pointer"
              >
                <Compass size={16} className="text-[#ef8606] dark:text-white" />
                <span>{t.aboutExploreCTA}</span>
              </button>

              <button
                type="button"
                onClick={onOpenAppQR}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#e4e7ec] bg-[#f6f7f9] px-4 text-xs font-semibold text-[#111318] transition-colors hover:bg-[#ebedf2] dark:border-[#242a36] dark:bg-[#1b202b] dark:text-white dark:hover:bg-[#242a38] cursor-pointer"
              >
                <QrCode size={16} className="text-[#0d9488] dark:text-[#2dd4bf]" />
                <span>{t.aboutAppQR}</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
