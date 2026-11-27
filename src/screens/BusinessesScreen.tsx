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
    <div className="min-h-screen bg-[#f8f7f4] px-4 pt-5 pb-24 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <header className="mb-5">
          <p className="text-xs font-semibold tracking-wider text-[#ef8606] uppercase">
            Motupe360 · Directorio Local
          </p>
          <h1 className="font-display mt-1 text-2xl font-semibold tracking-tight text-[#1c1611] sm:text-3xl">
            {t.businessesTitle}
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#5c5349]">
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
              className={`min-h-[40px] shrink-0 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[#1c1611] text-white'
                  : 'border border-[#eae6df] bg-white text-[#5c5349] hover:bg-[#f1eee8]'
              }`}
            >
              {cat === 'all' ? t.businessesCatAll : categoryLabels[cat]}
            </button>
          ))}
        </div>

        {/* Listings */}
        {loading ? (
          <div className="mb-8 rounded-2xl border border-[#eae6df] bg-white p-10 text-center text-sm text-[#7c7267]">
            {t.loading360}
          </div>
        ) : filteredBusinesses.length === 0 ? (
          <div className="mb-8 rounded-2xl border border-[#eae6df] bg-white p-10 text-center">
            <Store size={32} className="mx-auto mb-2.5 text-[#ef8606]" />
            <p className="text-sm text-[#5c5349]">{t.businessesEmpty}</p>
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
                  className={`flex flex-col overflow-hidden rounded-2xl border bg-white ${
                    biz.planTier === 'tourist'
                      ? 'border-[#ef8606]/45 shadow-sm'
                      : 'border-[#eae6df]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenBusinessViewer(biz)}
                    className="group relative block w-full overflow-hidden bg-[#1c1611] text-left cursor-pointer"
                  >
                    <img
                      src={biz.imageDataUrl}
                      alt={biz.name}
                      className="h-56 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 via-black/30 to-transparent px-4 py-2.5 text-white">
                      <span className="flex items-center gap-1.5 text-xs font-semibold">
                        {has360 ? (
                          <Compass size={14} className="text-[#ef8606]" />
                        ) : (
                          <ImageIcon size={14} className="text-[#ef8606]" />
                        )}
                        {has360 ? t.view360 : t.businessesViewPhoto}
                      </span>
                      {biz.planTier === 'tourist' ? (
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-[#f8ba5c]">
                          <Award size={12} />
                          {t.businessesTouristBadge}
                        </span>
                      ) : biz.planTier === 'featured' ? (
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-[#f8ba5c]">
                          <Sparkles size={12} />
                          {t.businessesFeaturedBadge}
                        </span>
                      ) : null}
                    </div>
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#ef8606]">
                          {categoryLabels[biz.category]}
                        </span>
                        {biz.schedule && (
                          <span className="flex items-center gap-1 truncate text-[#7c7267]">
                            <Clock size={12} className="shrink-0" />
                            {biz.schedule}
                          </span>
                        )}
                      </div>

                      <h2 className="font-display mt-1 text-lg font-semibold text-[#1c1611]">
                        {biz.name}
                      </h2>
                      <p className="mt-1 flex items-center gap-1 text-xs text-[#5c5349]">
                        <MapPin size={13} className="shrink-0 text-[#ef8606]" />
                        <span className="truncate">{biz.address}</span>
                      </p>
                      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#4a4138]">
                        {biz.description}
                      </p>

                      {biz.promoText && (
                        <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#fff8ed] px-3 py-2 text-xs font-semibold text-[#b45f00]">
                          <Tag size={13} className="mt-0.5 shrink-0 text-[#ef8606]" />
                          <span>{biz.promoText}</span>
                        </div>
                      )}

                      {biz.passportBenefit && (
                        <div className="mt-2 flex items-start gap-2 rounded-xl bg-[#f4f1ea] px-3 py-2 text-xs font-semibold text-[#1c1611]">
                          <Award size={13} className="mt-0.5 shrink-0 text-[#ef8606]" />
                          <span>{biz.passportBenefit}</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex gap-2 border-t border-[#f0ece6] pt-3.5">
                      {cleanWa && (
                        <a
                          href={`https://wa.me/${cleanWa}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => handleWhatsappTap(biz)}
                          className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                        >
                          <MessageCircle size={15} />
                          <span>WhatsApp</span>
                        </a>
                      )}
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#e2ddd5] bg-[#f8f7f4] px-3 text-xs font-semibold text-[#1c1611] transition-colors hover:bg-[#efebe4]"
                      >
                        <Navigation size={15} className="text-[#ef8606]" />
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
        <section className="rounded-2xl border border-[#eae6df] bg-white p-5 sm:p-7">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-[#ef8606] uppercase">
              {t.businessesAdvertiseTitle}
            </p>
            <h2 className="font-display mt-1 text-xl font-semibold text-[#1c1611] sm:text-2xl">
              {t.businessesPlansHeading}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5c5349] sm:text-sm">
              {t.businessesPlansSubheading}
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            {membershipPlans.map((plan) => (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 ${
                  plan.dark
                    ? 'border-[#1c1611] bg-[#1c1611] text-white'
                    : plan.highlighted
                      ? 'border-[#ef8606] bg-[#fffaf3] text-[#1c1611]'
                      : 'border-[#eae6df] bg-[#f8f7f4] text-[#1c1611]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-semibold uppercase tracking-wider ${
                        plan.dark ? 'text-[#f8ba5c]' : 'text-[#ef8606]'
                      }`}
                    >
                      {plan.tag}
                    </span>
                    {plan.badgeText && (
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          plan.dark
                            ? 'bg-white/15 text-[#f8ba5c]'
                            : 'bg-[#ef8606] text-white'
                        }`}
                      >
                        {plan.badgeText}
                      </span>
                    )}
                  </div>

                  <h3 className="font-display mt-1.5 text-lg font-semibold">
                    {plan.title}
                  </h3>
                  <p
                    className={`mt-1 text-xs leading-relaxed ${
                      plan.dark ? 'text-white/75' : 'text-[#5c5349]'
                    }`}
                  >
                    {plan.desc}
                  </p>

                  <ul className="mt-4 space-y-2">
                    {plan.perks.map((perk) => (
                      <li
                        key={perk}
                        className={`flex items-start gap-2 text-xs leading-snug ${
                          plan.dark ? 'text-white/90' : 'text-[#3c332b]'
                        }`}
                      >
                        <Check
                          size={14}
                          className={`mt-0.5 shrink-0 ${
                            plan.dark ? 'text-[#f8ba5c]' : 'text-[#ef8606]'
                          }`}
                        />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <a
                  href={buildPlanMailto(plan.title)}
                  className={`mt-5 flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition-colors ${
                    plan.dark
                      ? 'bg-[#ef8606] text-white hover:bg-[#d97704]'
                      : plan.highlighted
                        ? 'bg-[#1c1611] text-white hover:bg-[#332920]'
                        : 'border border-[#d8d2c7] bg-white text-[#1c1611] hover:bg-[#f0ece5]'
                  }`}
                >
                  <Store size={14} />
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
