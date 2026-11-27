import {
  Bus,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Compass,
  Download,
  QrCode,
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
    dateLabel: { es: '2 – 14 de febrero (Central: 5 feb)', en: 'Feb 2 – 14 (Main: Feb 5)' },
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
    dateLabel: { es: 'Marzo / Abril (Semana Santa)', en: 'March / April (Holy Week)' },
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
    dateLabel: { es: '2 – 14 de agosto (Central: 5 ago)', en: 'Aug 2 – 14 (Main: Aug 5)' },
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

  return (
    <div className="min-h-screen bg-[#faf9f8] px-4 pt-2 pb-24">
      <div className="mx-auto max-w-2xl space-y-4">
        {/* Hero Card */}
        <div className="overflow-hidden rounded-2xl bg-white shadow-[0_4px_12px_rgba(0,0,0,0.08)]">
          <div className="relative h-52 w-full sm:h-60">
            <img
              src="/assets/thumbnails/plaza_frontis_iglesia.png"
              alt={t.aboutTitle}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
            <div className="absolute right-4 bottom-4 left-4 text-white">
              <h1 className="text-2xl font-extrabold">{t.aboutTitle}</h1>
              <p className="mt-1 text-xs text-white/90 sm:text-sm">
                {t.aboutHeroSubtitle}
              </p>
            </div>
          </div>

          <div className="p-4">
            <p className="text-sm leading-relaxed text-[#444444]">
              {t.aboutIntro}
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#eeeeee] pt-3 text-center">
              <div className="rounded-xl bg-[#faf9f8] px-2 py-2">
                <div className="text-xs font-bold text-[#ef8606]">360°</div>
                <div className="mt-0.5 text-[11px] font-semibold text-[#231a0f]">
                  {t.aboutStatPlaces}
                </div>
              </div>
              <div className="rounded-xl bg-[#faf9f8] px-2 py-2">
                <div className="text-xs font-bold text-[#ef8606]">1 Día</div>
                <div className="mt-0.5 text-[11px] font-semibold text-[#231a0f]">
                  {t.aboutStatRoutes}
                </div>
              </div>
              <div className="rounded-xl bg-[#faf9f8] px-2 py-2">
                <div className="text-xs font-bold text-[#ef8606]">79 km</div>
                <div className="mt-0.5 text-[11px] font-semibold text-[#231a0f]">
                  {t.aboutStatDrive}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Festivities Calendar with Countdown */}
        <div className="rounded-2xl bg-white p-4 shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
          <div className="mb-3 flex items-center gap-2">
            <CalendarDays size={18} className="text-[#ef8606]" />
            <h2 className="text-sm font-bold text-[#231a0f]">{t.calendarTitle}</h2>
          </div>

          <div className="space-y-2.5">
            {sortedFestivities.map((ev, idx) => {
              const isNext = idx === 0;
              return (
                <div
                  key={ev.id}
                  className={`rounded-xl border p-3 ${
                    isNext
                      ? 'border-[#ef8606]/40 bg-[#fff7ed]'
                      : 'border-[#ece8e1] bg-[#faf9f8]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#ef8606]">
                      {ev.dateLabel[lang]}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        isNext
                          ? 'bg-[#ef8606] text-white'
                          : 'bg-white text-[#555555]'
                      }`}
                    >
                      {isNext ? `${t.calendarNextPrefix} · ` : ''}
                      {formatCountdown(ev.daysUntil)}
                    </span>
                  </div>
                  <h3 className="mt-1 text-xs font-bold text-[#231a0f] sm:text-sm">
                    {ev.title[lang]}
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#555555]">
                    {ev.detail[lang]}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Guide Sections */}
        <div className="space-y-3">
          <div className="flex items-start gap-3.5 rounded-2xl bg-white p-4 shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ef8606]/12 text-[#ef8606]">
              <Bus size={20} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#231a0f]">
                {t.aboutTransitTitle}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#555555] sm:text-sm">
                {t.aboutTransitText}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 rounded-2xl bg-white p-4 shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ef8606]/12 text-[#ef8606]">
              <Calendar size={20} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#231a0f]">
                {t.aboutFestivitiesTitle}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#555555] sm:text-sm">
                {t.aboutFestivitiesText}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 rounded-2xl bg-white p-4 shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ef8606]/12 text-[#ef8606]">
              <Sun size={20} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#231a0f]">
                {t.aboutClimateTitle}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#555555] sm:text-sm">
                {t.aboutClimateText}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 rounded-2xl bg-white p-4 shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ef8606]/12 text-[#ef8606]">
              <Utensils size={20} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#231a0f]">
                {t.aboutFoodTitle}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#555555] sm:text-sm">
                {t.aboutFoodText}
              </p>
            </div>
          </div>
        </div>

        {/* Offline Mode Card */}
        <div className="rounded-2xl border border-[#ef8606]/25 bg-white p-4 shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ef8606]/12 text-[#ef8606]">
              {offlineStatus.isComplete ? (
                <CheckCircle2 size={20} className="text-emerald-600" />
              ) : (
                <WifiOff size={20} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#231a0f]">
                  {t.offlinePackTitle}
                </h2>
                <span className="rounded-full bg-[#faf9f8] px-2.5 py-0.5 text-[11px] font-bold text-[#ef8606]">
                  {offlineStatus.cachedCount}/{offlineStatus.totalPanoramas} 360°
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#555555]">
                {t.offlinePackDesc}
              </p>

              {packProgress && (
                <div className="mt-3">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#f0ece6]">
                    <div
                      className="h-full bg-[#ef8606] transition-all"
                      style={{
                        width: `${Math.round(
                          (packProgress.done / Math.max(1, packProgress.total)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-[#666666]">
                    {packProgress.done} / {packProgress.total} {t.offlinePackProgress}
                  </p>
                </div>
              )}

              <button
                type="button"
                disabled={isDownloadingPack}
                onClick={() => void handleDownloadOfflinePack()}
                className={`mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full px-4 text-xs font-bold transition-colors cursor-pointer ${
                  offlineStatus.isComplete
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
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
            </div>
          </div>
        </div>

        {/* Credits & Diffusion Card */}
        <div className="rounded-2xl bg-white p-4 shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
          <div className="flex items-center gap-3">
            <img
              src="/assets/logo_junior_mattos.png"
              alt="Junior Mattos"
              className="h-12 w-12 shrink-0 rounded-full border border-[#eeeeee] object-cover"
            />
            <div>
              <h2 className="text-sm font-bold text-[#231a0f]">
                {t.aboutCreditsTitle}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[#555555]">
                {t.aboutCreditsText}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={onExplore}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#ef8606] py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#d97704] cursor-pointer"
            >
              <Compass size={16} />
              <span>{t.aboutExploreCTA}</span>
            </button>

            <button
              type="button"
              onClick={onOpenAppQR}
              className="flex flex-1 items-center justify-center gap-2 rounded-full border-2 border-[#ef8606] bg-white py-2.5 text-xs font-bold text-[#ef8606] transition-colors hover:bg-[#fff7ed] cursor-pointer"
            >
              <QrCode size={16} />
              <span>{t.aboutAppQR}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
