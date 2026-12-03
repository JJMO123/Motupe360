import { Award, Compass, Crown, Flame, Share2, Sparkles, Trees } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Place } from '../data/places';
import { Language, uiText } from '../i18n/translations';

export type PassportBadge = {
  id: string;
  title: string;
  requirement: string;
  unlocked: boolean;
  progressText: string;
  icon: React.ReactNode;
};

type VisitorPassportProps = {
  allPlaces: Place[];
  visitedIds: string[];
  lang: Language;
  variant?: 'compact' | 'full';
  onOpenFull?: () => void;
};

export const VisitorPassport: React.FC<VisitorPassportProps> = ({
  allPlaces,
  visitedIds,
  lang,
  variant = 'full',
  onOpenFull,
}) => {
  const t = uiText[lang];
  const [toast, setToast] = useState<string | null>(null);

  const visitedSet = useMemo(() => new Set(visitedIds), [visitedIds]);
  const visitedPlaces = useMemo(
    () => allPlaces.filter((p) => visitedSet.has(p.id)),
    [allPlaces, visitedSet]
  );

  const badges: PassportBadge[] = useMemo(() => {
    const religiousTotal = allPlaces.filter((p) => p.category === 'religious').length;
    const religiousVisited = visitedPlaces.filter((p) => p.category === 'religious').length;

    const natureTotal = allPlaces.filter((p) => p.category === 'nature').length;
    const natureVisited = visitedPlaces.filter((p) => p.category === 'nature').length;

    const cultureTotal = allPlaces.filter((p) => p.category === 'culture').length;
    const cultureVisited = visitedPlaces.filter((p) => p.category === 'culture').length;

    const ambassadorTarget = Math.min(8, Math.max(1, allPlaces.length));

    return [
      {
        id: 'first-step',
        title: lang === 'en' ? 'First Panorama' : 'Primer Paso',
        requirement: lang === 'en' ? 'Explore 1 destination' : 'Visita 1 lugar',
        unlocked: visitedPlaces.length >= 1,
        progressText: `${Math.min(1, visitedPlaces.length)}/1`,
        icon: <Compass size={18} />,
      },
      {
        id: 'chalpon-pilgrim',
        title: lang === 'en' ? 'Chalpón Pilgrim' : 'Peregrino de Chalpón',
        requirement:
          lang === 'en' ? 'Visit 2 religious sites' : 'Visita 2 sitios religiosos',
        unlocked: religiousVisited >= Math.min(2, religiousTotal),
        progressText: `${religiousVisited}/${Math.min(2, religiousTotal)}`,
        icon: <Flame size={18} />,
      },
      {
        id: 'nature-soul',
        title: lang === 'en' ? 'Valley Explorer' : 'Alma del Valle',
        requirement:
          lang === 'en' ? 'Visit 2 nature & park spots' : 'Visita 2 sitios naturales o parques',
        unlocked: natureVisited >= Math.min(2, natureTotal),
        progressText: `${natureVisited}/${Math.min(2, natureTotal)}`,
        icon: <Trees size={18} />,
      },
      {
        id: 'cultural-chronicler',
        title: lang === 'en' ? 'Cultural Chronicler' : 'Cronista Cultural',
        requirement:
          lang === 'en' ? 'Visit 2 cultural landmarks' : 'Visita 2 hitos culturales',
        unlocked: cultureVisited >= Math.min(2, cultureTotal),
        progressText: `${cultureVisited}/${Math.min(2, cultureTotal)}`,
        icon: <Sparkles size={18} />,
      },
      {
        id: 'motupe-ambassador',
        title: lang === 'en' ? 'Peru 360° Ambassador' : 'Embajador Perú 360°',
        requirement:
          lang === 'en'
            ? `Explore ${ambassadorTarget}+ places`
            : `Explora ${ambassadorTarget}+ lugares`,
        unlocked: visitedPlaces.length >= ambassadorTarget,
        progressText: `${visitedPlaces.length}/${ambassadorTarget}`,
        icon: <Crown size={18} />,
      },
    ];
  }, [allPlaces, visitedPlaces, lang]);

  const unlockedCount = badges.filter((b) => b.unlocked).length;
  const pct =
    allPlaces.length > 0
      ? Math.min(100, Math.round((visitedPlaces.length / allPlaces.length) * 100))
      : 0;

  const handleSharePassport = async () => {
    const unlockedNames = badges
      .filter((b) => b.unlocked)
      .map((b) => b.title)
      .join(', ');
    const summaryText =
      lang === 'en'
        ? `My Peru 360° Passport: ${visitedPlaces.length}/${allPlaces.length} places explored and ${unlockedCount}/${badges.length} badges unlocked${unlockedNames ? ` (${unlockedNames})` : ''}!`
        : `Mi Pasaporte Perú 360°: ¡${visitedPlaces.length}/${allPlaces.length} lugares explorados y ${unlockedCount}/${badges.length} insignias desbloqueadas${unlockedNames ? ` (${unlockedNames})` : ''}!`;
    const shareUrl = `${window.location.origin}/#/explore`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: t.passportTitle,
          text: summaryText,
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled or unavailable; copy to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(`${summaryText} ${shareUrl}`);
      setToast(t.passportToastCopied);
      window.setTimeout(() => setToast(null), 2400);
    } catch {
      // ignore clipboard errors
    }
  };

  if (variant === 'compact') {
    return (
      <div className="mb-4 rounded-2xl border border-[#E7E5E4] bg-white px-4 py-3.5 shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1C1917] text-[#F97316]">
              <Award size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-bold text-[#1C1917]">
                  {t.passportTitle}
                </span>
                <span className="rounded-md border border-[#FDBA74]/50 bg-[#FFF7ED] px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#EA580C]">
                  {unlockedCount}/{badges.length}
                </span>
              </div>
              <p className="text-[11px] text-[#57534E] tabular-nums">
                {visitedPlaces.length} / {allPlaces.length} {t.passportProgressSuffix} ({pct}%)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {onOpenFull && (
              <button
                type="button"
                onClick={onOpenFull}
                className="rounded-lg border border-[#E7E5E4] bg-[#FAF9F6] px-2.5 py-1.5 text-[11px] font-semibold text-[#1C1917] transition-colors hover:border-[#FDBA74] hover:bg-[#FFF7ED] cursor-pointer"
              >
                {lang === 'en' ? 'View badges' : 'Ver insignias'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleSharePassport()}
              aria-label={t.passportShare}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7E5E4] bg-white text-[#F97316] transition-colors hover:border-[#FDBA74] hover:bg-[#FFF7ED] cursor-pointer"
            >
              <Share2 size={14} />
            </button>
          </div>
        </div>

        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E7E5E4]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#1C1917] via-[#EA580C] to-[#F97316] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        {toast && (
          <p className="mt-2 text-[11px] font-semibold text-[#EA580C]">{toast}</p>
        )}
      </div>
    );
  }

  return (
    <div className="mb-5 rounded-2xl border border-[#E7E5E4] bg-white p-4 shadow-[0_8px_24px_rgba(28,25,23,0.06)] sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Award size={18} className="text-[#F97316]" />
            <h2 className="font-display text-lg font-bold text-[#1C1917]">
              {t.passportTitle}
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#57534E]">{t.passportSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => void handleSharePassport()}
          className="flex items-center gap-1.5 rounded-xl bg-[#1C1917] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#292524] cursor-pointer"
        >
          <Share2 size={13} className="text-[#F97316]" />
          <span>{t.passportShare}</span>
        </button>
      </div>

      <div className="mt-3">
        <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
          <span className="text-[#57534E]">
            {visitedPlaces.length} / {allPlaces.length} {t.passportProgressSuffix}
          </span>
          <span className="tabular-nums text-[#EA580C]">{pct}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#E7E5E4]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#1C1917] via-[#EA580C] to-[#F97316] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {badges.map((badge) => (
          <div
            key={badge.id}
            className={`flex items-center gap-3 rounded-xl border p-3 transition-colors ${
              badge.unlocked
                ? 'border-[#FDBA74] bg-[#FFF7ED]'
                : 'border-[#E7E5E4] bg-[#FAF9F6] opacity-85'
            }`}
          >
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                badge.unlocked
                  ? 'bg-[#EA580C] text-white'
                  : 'bg-[#E7E5E4] text-[#78716C]'
              }`}
            >
              {badge.icon}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <p className="truncate text-xs font-bold text-[#1C1917]">
                  {badge.title}
                </p>
                <span
                  className={`shrink-0 text-[10px] font-bold tabular-nums ${
                    badge.unlocked ? 'text-[#EA580C]' : 'text-[#78716C]'
                  }`}
                >
                  {badge.unlocked ? t.passportBadgeUnlocked : badge.progressText}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-[#57534E]">
                {badge.requirement}
              </p>
            </div>
          </div>
        ))}
      </div>

      {toast && (
        <p className="mt-3 text-xs font-semibold text-[#EA580C]">{toast}</p>
      )}
    </div>
  );
};
