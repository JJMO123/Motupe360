import {
  collection,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Award,
  Check,
  Clock,
  Compass,
  Image as ImageIcon,
  MapPin,
  MessageCircle,
  Navigation,
  Sparkles,
  Store,
  Tag,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { PanoramaModal, PanoramaModalItem } from '../components/PanoramaModal';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Language, uiText } from '../i18n/translations';
import { trackVisit } from '../utils/analytics';
import {
  BusinessCategory,
  BusinessRecord,
  getPlanTierRank,
  mapBusinessDoc,
  parseBusinessPlanTier,
} from '../utils/businesses';
import { loadBusinessesCache, saveBusinessesCache } from '../utils/offlineCache';

type BusinessesScreenProps = {
  lang: Language;
};

export const BusinessesScreen: React.FC<BusinessesScreenProps> = ({ lang }) => {
  const { user } = useAuth();
  const t = uiText[lang];
  const [businesses, setBusinesses] = useState<BusinessRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'all' | BusinessCategory>('all');
  const [viewerItem, setViewerItem] = useState<PanoramaModalItem | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);

    void loadBusinessesCache().then((cached) => {
      if (active && cached.length > 0) {
        const now = Date.now();
        const validCached = cached
          .filter((item) => item.membershipExpiresAtMs > now)
          .map((item) => ({
            ...item,
            planTier: parseBusinessPlanTier(item.planTier),
            is360: typeof item.is360 === 'boolean' ? item.is360 : item.planTier !== 'standard',
          }));
        setBusinesses((prev) => (prev.length > 0 ? prev : validCached));
        setLoading(false);
      }
    });

    const q = query(collection(db, 'businesses'), where('status', '==', 'active'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const items = snap.docs
          .map((d) => mapBusinessDoc({ id: d.id, data: () => d.data() }))
          .filter((item) => item.membershipExpiresAtMs > now)
          .sort((a, b) => {
            const rankDiff = getPlanTierRank(a.planTier) - getPlanTierRank(b.planTier);
            if (rankDiff !== 0) return rankDiff;
            return a.name.localeCompare(b.name);
          });
        setBusinesses(items);
        setLoading(false);
        void saveBusinessesCache(items);
      },
      (error) => {
        setLoading(false);
        if (navigator.onLine) {
          handleFirestoreError(error, OperationType.LIST, 'businesses?status=active');
        }
      }
    );
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const categoryLabels: Record<BusinessCategory, string> = useMemo(
    () => ({
      restaurant: t.businessesCatRestaurant,
      lodging: t.businessesCatLodging,
      crafts: t.businessesCatCrafts,
      tours: t.businessesCatTours,
      services: t.businessesCatServices,
    }),
    [t]
  );

  const filteredBusinesses = useMemo(() => {
    if (categoryFilter === 'all') return businesses;
    return businesses.filter((b) => b.category === categoryFilter);
  }, [businesses, categoryFilter]);

  const buildPlanMailto = (planName: string) => {
    const subject = encodeURIComponent(`Membresía Motupe360 – ${planName}`);
    const body = encodeURIComponent(
      lang === 'en'
        ? `Hi Junior, I would like to request the ${planName} for my business in Motupe.\n\nBusiness name:\nCategory:\nAddress:\nWhatsApp:`
        : `Hola Junior, quiero solicitar el ${planName} para mi negocio en Motupe.\n\nNombre del negocio:\nRubro:\nDirección:\nWhatsApp:`
    );
    return `mailto:jjunior.mattos23@gmail.com?subject=${subject}&body=${body}`;
  };

  const membershipPlans = useMemo(
    () => [
      {
        id: 'standard' as const,
        title: t.businessesPlanBasicTitle,
        tag: t.businessesPlanBasicTag,
        desc: t.businessesPlanBasicDesc,
        perks: t.businessesPlanBasicPerks,
        badgeText: '',
        highlighted: false,
        dark: false,
      },
      {
        id: 'featured' as const,
        title: t.businessesPlanFeaturedTitle,
        tag: t.businessesPlanFeaturedTag,
        desc: t.businessesPlanFeaturedDesc,
        perks: t.businessesPlanFeaturedPerks,
        badgeText: t.businessesPlanRecommended,
        highlighted: true,
        dark: false,
      },
      {
        id: 'tourist' as const,
        title: t.businessesPlanTouristTitle,
        tag: t.businessesPlanTouristTag,
        desc: t.businessesPlanTouristDesc,
        perks: t.businessesPlanTouristPerks,
        badgeText: t.businessesPlanSeason,
        highlighted: false,
        dark: true,
      },
    ],
    [t]
  );

  const handleOpenBusinessViewer = (biz: BusinessRecord) => {
    void trackVisit({
      screen: 'businesses',
      placeId: `biz_view_${biz.id}`,
      lang,
      user,
    });
    setViewerItem({
      title: biz.name,
      subtitle: categoryLabels[biz.category],
      description: biz.description,
      imageUrl: biz.imageDataUrl,
      is360: biz.is360 !== false,
      whatsapp: biz.whatsapp,
      address: biz.address,
      schedule: biz.schedule,
      latitude: biz.latitude,
      longitude: biz.longitude,
    });
  };

  const handleWhatsappTap = (biz: BusinessRecord) => {
    void trackVisit({
      screen: 'businesses',
      placeId: `biz_wa_${biz.id}`,
      lang,
      user,
    });
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] px-4 pt-5 pb-24 text-[#1C1917] sm:px-6">
      <div className="mx-auto max-w-5xl">
        <header className="mb-5">
          <p className="text-xs font-bold tracking-[0.14em] text-[#F97316] uppercase">
            Motupe360 · Directorio Local
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
            {t.businessesTitle}
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#57534E]">
            {t.businessesSubtitle}
          </p>
        </header>

        {/* Category Filter Strip */}
        <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto pb-1">
          {(
            ['all', 'restaurant', 'lodging', 'crafts', 'tours', 'services'] as const
          ).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[40px] shrink-0 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[#1C1917] text-white'
                  : 'border border-[#E7E5E4] bg-white text-[#57534E] hover:border-[#FDBA74] hover:text-[#1C1917]'
              }`}
            >
              {cat === 'all' ? t.businessesCatAll : categoryLabels[cat]}
            </button>
          ))}
        </div>

        {/* Listings */}
        {loading ? (
          <div className="mb-8 rounded-2xl border border-[#E7E5E4] bg-white p-10 text-center text-sm text-[#57534E] shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
            {t.loading360}
          </div>
        ) : filteredBusinesses.length === 0 ? (
          <div className="mb-8 rounded-2xl border border-[#E7E5E4] bg-white p-10 text-center shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
            <Store size={32} className="mx-auto mb-2.5 text-[#F97316]" />
            <p className="text-sm text-[#57534E]">{t.businessesEmpty}</p>
          </div>
        ) : (
          <div className="mb-8 grid grid-cols-1 gap-5 md:grid-cols-2">
            {filteredBusinesses.map((biz) => {
              const cleanWa = biz.whatsapp.replace(/[^0-9]/g, '');
              const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${biz.latitude},${biz.longitude}`;
              const has360 = biz.is360 !== false;

              return (
                <article
                  key={biz.id}
                  className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-[0_8px_24px_rgba(28,25,23,0.06)] transition-colors hover:border-[#FDBA74] ${
                    biz.planTier === 'tourist'
                      ? 'border-[#FDBA74]'
                      : 'border-[#E7E5E4]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenBusinessViewer(biz)}
                    className="group relative block w-full overflow-hidden bg-[#1C1917] text-left cursor-pointer"
                  >
                    <img
                      src={biz.imageDataUrl}
                      alt={biz.name}
                      className="h-56 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                    {has360 && (
                      <span className="pointer-events-none absolute top-3 right-3 inline-flex items-center gap-1 rounded-full border border-[#FDBA74] bg-[#FFF7ED] px-2.5 py-0.5 text-[11px] font-bold text-[#EA580C]">
                        <Compass size={11} />
                        360°
                      </span>
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-[#1C1917]/80 via-[#1C1917]/30 to-transparent px-4 py-2.5 text-white">
                      <span className="flex items-center gap-1.5 text-xs font-semibold">
                        {has360 ? (
                          <Compass size={14} className="text-[#F97316]" />
                        ) : (
                          <ImageIcon size={14} className="text-[#F97316]" />
                        )}
                        {has360 ? t.view360 : t.businessesViewPhoto}
                      </span>
                      {biz.planTier === 'tourist' ? (
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-[#FDBA74]">
                          <Award size={12} />
                          {t.businessesTouristBadge}
                        </span>
                      ) : biz.planTier === 'featured' ? (
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-white">
                          <Sparkles size={12} className="text-[#F97316]" />
                          {t.businessesFeaturedBadge}
                        </span>
                      ) : null}
                    </div>
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold tracking-wide text-[#F97316]">
                          {categoryLabels[biz.category]}
                        </span>
                        {biz.schedule && (
                          <span className="flex items-center gap-1 truncate text-[#57534E]">
                            <Clock size={12} className="shrink-0 text-[#78716C]" />
                            {biz.schedule}
                          </span>
                        )}
                      </div>

                      <h2 className="font-display mt-1 text-lg font-bold text-[#1C1917]">
                        {biz.name}
                      </h2>
                      <p className="mt-1 flex items-center gap-1 text-xs text-[#57534E]">
                        <MapPin size={13} className="shrink-0 text-[#F97316]" />
                        <span className="truncate">{biz.address}</span>
                      </p>
                      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#57534E]">
                        {biz.description}
                      </p>

                      {biz.promoText && (
                        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#FDBA74]/50 bg-[#FFF7ED] px-3 py-2 text-xs font-semibold text-[#EA580C]">
                          <Tag size={13} className="mt-0.5 shrink-0 text-[#F97316]" />
                          <span>{biz.promoText}</span>
                        </div>
                      )}

                      {biz.passportBenefit && (
                        <div className="mt-2 flex items-start gap-2 rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-3 py-2 text-xs font-semibold text-[#1C1917]">
                          <Award size={13} className="mt-0.5 shrink-0 text-[#F97316]" />
                          <span>{biz.passportBenefit}</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex gap-2 border-t border-[#E7E5E4] pt-3.5">
                      {cleanWa && (
                        <a
                          href={`https://wa.me/${cleanWa}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => handleWhatsappTap(biz)}
                          className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1C1917] px-3 text-xs font-bold text-white transition-colors hover:bg-[#292524]"
                        >
                          <MessageCircle size={15} className="text-[#F97316]" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-3 text-xs font-bold text-[#1C1917] transition-colors hover:border-[#FDBA74] hover:bg-[#FFF7ED]"
                      >
                        <Navigation size={15} className="text-[#F97316]" />
                        <span>{t.location}</span>
                      </a>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Membership Plans Showcase for Local Businesses */}
        <section className="rounded-2xl border border-[#E7E5E4] bg-white p-5 shadow-[0_8px_24px_rgba(28,25,23,0.06)] sm:p-7">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.14em] text-[#F97316] uppercase">
              {t.businessesAdvertiseTitle}
            </p>
            <h2 className="font-display mt-1 text-xl font-bold text-[#1C1917] sm:text-2xl">
              {t.businessesPlansHeading}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#57534E] sm:text-sm">
              {t.businessesPlansSubheading}
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            {membershipPlans.map((plan) => (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 ${
                  plan.dark
                    ? 'border-[#1C1917] bg-[#1C1917] text-white shadow-[0_8px_24px_rgba(28,25,23,0.16)]'
                    : plan.highlighted
                      ? 'border-[#FDBA74] bg-[#FFF7ED] text-[#1C1917]'
                      : 'border-[#E7E5E4] bg-[#FAF9F6] text-[#1C1917]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider ${
                        plan.dark ? 'text-[#FDBA74]' : 'text-[#EA580C]'
                      }`}
                    >
                      {plan.tag}
                    </span>
                    {plan.badgeText && (
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          plan.dark
                            ? 'bg-white/15 text-[#FDBA74]'
                            : 'bg-[#EA580C] text-white'
                        }`}
                      >
                        {plan.badgeText}
                      </span>
                    )}
                  </div>

                  <h3 className="font-display mt-1.5 text-lg font-bold">
                    {plan.title}
                  </h3>
                  <p
                    className={`mt-1 text-xs leading-relaxed ${
                      plan.dark ? 'text-white/80' : 'text-[#57534E]'
                    }`}
                  >
                    {plan.desc}
                  </p>

                  <ul className="mt-4 space-y-2">
                    {plan.perks.map((perk) => (
                      <li
                        key={perk}
                        className={`flex items-start gap-2 text-xs leading-snug ${
                          plan.dark ? 'text-white/90' : 'text-[#57534E]'
                        }`}
                      >
                        <Check
                          size={14}
                          className="mt-0.5 shrink-0 text-[#F97316]"
                        />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <a
                  href={buildPlanMailto(plan.title)}
                  className={`mt-5 flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold transition-colors ${
                    plan.dark
                      ? 'bg-[#EA580C] text-white hover:bg-[#C2410C]'
                      : plan.highlighted
                        ? 'bg-[#1C1917] text-white hover:bg-[#292524]'
                        : 'border border-[#E7E5E4] bg-white text-[#1C1917] hover:border-[#FDBA74] hover:bg-[#FFF7ED]'
                  }`}
                >
                  <Store size={14} className={plan.dark || plan.highlighted ? 'text-white' : 'text-[#F97316]'} />
                  <span>{t.businessesPlanCTA}</span>
                </a>
              </div>
            ))}
          </div>
        </section>
      </div>

      <PanoramaModal
        item={viewerItem}
        onClose={() => setViewerItem(null)}
        lang={lang}
      />
    </div>
  );
};
