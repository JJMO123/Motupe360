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
    <div className="min-h-screen bg-[#f7f7f8] px-4 pt-5 pb-24 text-[#111318] sm:px-6">
      <div className="mx-auto max-w-5xl">
        <header className="mb-5">
          <p className="text-xs font-bold tracking-[0.14em] text-[#ef8606] uppercase">
            Motupe360 · Directorio Local
          </p>
          <h1 className="font-display mt-1 text-2xl font-semibold tracking-tight text-[#111318] sm:text-3xl">
            {t.businessesTitle}
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#4a505c]">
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
                  ? 'bg-[#111318] text-white'
                  : 'border border-[#e5e7ec] bg-white text-[#4a505c] hover:border-[#111318]/25 hover:text-[#111318]'
              }`}
            >
              {cat === 'all' ? t.businessesCatAll : categoryLabels[cat]}
            </button>
          ))}
        </div>

        {/* Listings */}
        {loading ? (
          <div className="mb-8 rounded-2xl border border-[#e5e7ec] bg-white p-10 text-center text-sm text-[#4a505c]">
            {t.loading360}
          </div>
        ) : filteredBusinesses.length === 0 ? (
          <div className="mb-8 rounded-2xl border border-[#e5e7ec] bg-white p-10 text-center">
            <Store size={32} className="mx-auto mb-2.5 text-[#ef8606]" />
            <p className="text-sm text-[#4a505c]">{t.businessesEmpty}</p>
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
                  className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-[0_2px_10px_rgba(17,19,24,0.03)] ${
                    biz.planTier === 'tourist'
                      ? 'border-[#ef8606]/70 shadow-[0_10px_24px_-12px_rgba(239,134,6,0.28)]'
                      : 'border-[#e5e7ec]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenBusinessViewer(biz)}
                    className="group relative block w-full overflow-hidden bg-[#111318] text-left cursor-pointer"
                  >
                    <img
                      src={biz.imageDataUrl}
                      alt={biz.name}
                      className="h-56 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/80 via-black/30 to-transparent px-4 py-2.5 text-white">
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
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-white">
                          <Sparkles size={12} className="text-[#ef8606]" />
                          {t.businessesFeaturedBadge}
                        </span>
                      ) : null}
                    </div>
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold tracking-wide text-[#ef8606]">
                          {categoryLabels[biz.category]}
                        </span>
                        {biz.schedule && (
                          <span className="flex items-center gap-1 truncate text-[#4a505c]">
                            <Clock size={12} className="shrink-0 text-[#6e7585]" />
                            {biz.schedule}
                          </span>
                        )}
                      </div>

                      <h2 className="font-display mt-1 text-lg font-semibold text-[#111318]">
                        {biz.name}
                      </h2>
                      <p className="mt-1 flex items-center gap-1 text-xs text-[#4a505c]">
                        <MapPin size={13} className="shrink-0 text-[#ef8606]" />
                        <span className="truncate">{biz.address}</span>
                      </p>
                      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#4a505c]">
                        {biz.description}
                      </p>

                      {biz.promoText && (
                        <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#fff6eb] px-3 py-2 text-xs font-semibold text-[#9a4d00]">
                          <Tag size={13} className="mt-0.5 shrink-0 text-[#ef8606]" />
                          <span>{biz.promoText}</span>
                        </div>
                      )}

                      {biz.passportBenefit && (
                        <div className="mt-2 flex items-start gap-2 rounded-xl border border-[#e5e7ec] bg-[#f7f7f8] px-3 py-2 text-xs font-semibold text-[#111318]">
                          <Award size={13} className="mt-0.5 shrink-0 text-[#ef8606]" />
                          <span>{biz.passportBenefit}</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex gap-2 border-t border-[#eceef2] pt-3.5">
                      {cleanWa && (
                        <a
                          href={`https://wa.me/${cleanWa}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => handleWhatsappTap(biz)}
                          className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#111318] px-3 text-xs font-bold text-white transition-colors hover:bg-[#222733]"
                        >
                          <MessageCircle size={15} className="text-[#ef8606]" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#e5e7ec] bg-[#f7f7f8] px-3 text-xs font-bold text-[#111318] transition-colors hover:border-[#111318]/25 hover:bg-[#f1f2f5]"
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
        <section className="rounded-2xl border border-[#e5e7ec] bg-white p-5 shadow-[0_2px_10px_rgba(17,19,24,0.03)] sm:p-7">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.14em] text-[#ef8606] uppercase">
              {t.businessesAdvertiseTitle}
            </p>
            <h2 className="font-display mt-1 text-xl font-semibold text-[#111318] sm:text-2xl">
              {t.businessesPlansHeading}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4a505c] sm:text-sm">
              {t.businessesPlansSubheading}
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            {membershipPlans.map((plan) => (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 ${
                  plan.dark
                    ? 'border-[#111318] bg-[#111318] text-white shadow-[0_16px_36px_-14px_rgba(17,19,24,0.45)]'
                    : plan.highlighted
                      ? 'border-[#ef8606] bg-[#fff6eb] text-[#111318]'
                      : 'border-[#e5e7ec] bg-[#f7f7f8] text-[#111318]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider ${
                        plan.dark ? 'text-[#f8ba5c]' : 'text-[#ef8606]'
                      }`}
                    >
                      {plan.tag}
                    </span>
                    {plan.badgeText && (
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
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
                      plan.dark ? 'text-white/80' : 'text-[#4a505c]'
                    }`}
                  >
                    {plan.desc}
                  </p>

                  <ul className="mt-4 space-y-2">
                    {plan.perks.map((perk) => (
                      <li
                        key={perk}
                        className={`flex items-start gap-2 text-xs leading-snug ${
                          plan.dark ? 'text-white/90' : 'text-[#4a505c]'
                        }`}
                      >
                        <Check
                          size={14}
                          className="mt-0.5 shrink-0 text-[#ef8606]"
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
                      ? 'bg-[#ef8606] text-white hover:bg-[#d97704]'
                      : plan.highlighted
                        ? 'bg-[#111318] text-white hover:bg-[#222733]'
                        : 'border border-[#e5e7ec] bg-white text-[#111318] hover:border-[#111318]/25 hover:bg-[#f1f2f5]'
                  }`}
                >
                  <Store size={14} className={plan.dark || plan.highlighted ? 'text-white' : 'text-[#ef8606]'} />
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
