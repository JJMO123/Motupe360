import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  Award,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Image as ImageIcon,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Send,
  Sparkles,
  Store,
  Tag,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { PanoramaModal, PanoramaModalItem } from '../components/PanoramaModal';
import { useAuth } from '../context/AuthContext';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../firebase';
import { Language, uiText } from '../i18n/translations';
import { trackVisit } from '../utils/analytics';
import {
  BusinessCategory,
  BusinessPlanTier,
  BusinessRecord,
  getPlanTierRank,
  mapBusinessDoc,
  parseBusinessPlanTier,
} from '../utils/businesses';
import { loadBusinessesCache, saveBusinessesCache } from '../utils/offlineCache';
import { getCityById } from '../data/cities';

type BusinessesScreenProps = {
  lang: Language;
  activeCityId: string;
};

export const BusinessesScreen: React.FC<BusinessesScreenProps> = ({ lang, activeCityId }) => {
  const { user } = useAuth();
  const t = uiText[lang];
  const activeCity = useMemo(() => getCityById(activeCityId), [activeCityId]);
  const [businesses, setBusinesses] = useState<BusinessRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'all' | BusinessCategory>('all');
  const [viewerItem, setViewerItem] = useState<PanoramaModalItem | null>(null);

  useEffect(() => {
    setCategoryFilter('all');
  }, [activeCityId]);

  // Quick plan request modal state
  const [selectedPlanTier, setSelectedPlanTier] = useState<BusinessPlanTier | null>(null);
  const [reqBizName, setReqBizName] = useState('');
  const [reqCategory, setReqCategory] = useState<BusinessCategory>('restaurant');
  const [reqContactName, setReqContactName] = useState('');
  const [reqWhatsapp, setReqWhatsapp] = useState('');
  const [reqNotes, setReqNotes] = useState('');
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);
  const [reqSuccess, setReqSuccess] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);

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

  const cityBusinesses = useMemo(
    () => businesses.filter((b) => (b.cityId || 'motupe') === activeCityId),
    [businesses, activeCityId]
  );

  const filteredBusinesses = useMemo(() => {
    if (categoryFilter === 'all') return cityBusinesses;
    return cityBusinesses.filter((b) => b.category === categoryFilter);
  }, [cityBusinesses, categoryFilter]);

  const membershipPlans = useMemo(
    () => [
      {
        id: 'standard' as const,
        title: t.businessesPlanBasicTitle,
        tag: t.businessesPlanBasicTag,
        summary: t.businessesPlanBasicSummary,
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
        summary: t.businessesPlanFeaturedSummary,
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
        summary: t.businessesPlanTouristSummary,
        desc: t.businessesPlanTouristDesc,
        perks: t.businessesPlanTouristPerks,
        badgeText: t.businessesPlanSeason,
        highlighted: false,
        dark: true,
      },
    ],
    [t]
  );

  const selectedPlanObj = useMemo(
    () => membershipPlans.find((p) => p.id === selectedPlanTier) ?? membershipPlans[1],
    [membershipPlans, selectedPlanTier]
  );

  const openPlanModal = (tier: BusinessPlanTier) => {
    setSelectedPlanTier(tier);
    setReqError(null);
    setReqSuccess(false);
    setCopiedMsg(false);
    if (!reqContactName && user?.displayName) {
      setReqContactName(user.displayName);
    }
  };

  const prefilledInquiryMessage = useMemo(() => {
    const biz = reqBizName.trim() || '-';
    const cat = categoryLabels[reqCategory];
    const contact = reqContactName.trim() || '-';
    const wa = reqWhatsapp.trim() || '-';
    const notes = reqNotes.trim();
    if (lang === 'en') {
      return `Hi Junior, I would like to request the ${selectedPlanObj.title} on Peru in 360° (${activeCity.name}).\n• Business: ${biz} (${cat})\n• Contact: ${contact}\n• WhatsApp: ${wa}${notes ? `\n• Notes: ${notes}` : ''}`;
    }
    return `Hola Junior, quiero solicitar el ${selectedPlanObj.title} en Perú en 360° (${activeCity.name}).\n• Negocio: ${biz} (${cat})\n• Contacto: ${contact}\n• WhatsApp: ${wa}${notes ? `\n• Detalle: ${notes}` : ''}`;
  }, [
    reqBizName,
    reqCategory,
    reqContactName,
    reqWhatsapp,
    reqNotes,
    selectedPlanObj.title,
    categoryLabels,
    activeCity.name,
    lang,
  ]);

  const inquiryMailtoUrl = useMemo(() => {
    const subject = encodeURIComponent(
      `Membresía Perú en 360° (${activeCity.name}) – ${selectedPlanObj.title}`
    );
    const body = encodeURIComponent(prefilledInquiryMessage);
    return `mailto:${ADMIN_EMAIL}?subject=${subject}&body=${body}`;
  }, [activeCity.name, selectedPlanObj.title, prefilledInquiryMessage]);

  const handleSubmitPlanRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlanTier) return;
    const cleanBiz = reqBizName.trim().slice(0, 100);
    const cleanContact = reqContactName.trim().slice(0, 80);
    const cleanWa = reqWhatsapp.trim().slice(0, 30);
    const cleanNotes = reqNotes.trim().slice(0, 300);

    if (cleanBiz.length < 2 || cleanContact.length < 2 || cleanWa.length < 6) {
      setReqError(t.planErrorFields);
      return;
    }

    setReqError(null);
    setReqSubmitting(true);
    try {
      const inquiryId = `inq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
      await setDoc(doc(db, 'business_inquiries', inquiryId), {
        planTier: selectedPlanTier,
        businessName: cleanBiz,
        category: reqCategory,
        contactName: cleanContact,
        whatsapp: cleanWa,
        notes: cleanNotes,
        uid: user?.uid || '',
        deviceType: isMobile ? 'mobile' : 'desktop',
        createdAt: serverTimestamp(),
      });
      setReqSuccess(true);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, 'business_inquiries');
      } catch {
        setReqError(t.planErrorFields);
      }
    } finally {
      setReqSubmitting(false);
    }
  };

  const handleCopyPrefilledMsg = async () => {
    try {
      await navigator.clipboard.writeText(prefilledInquiryMessage);
      setCopiedMsg(true);
      window.setTimeout(() => setCopiedMsg(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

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

  const handleOpenDemoViewer = () => {
    setViewerItem({
      title: t.businessesDemoName,
      subtitle: t.businessesDemoBadge,
      description: t.businessesDemoDesc,
      imageUrl: '/assets/images-opt/plazaprincipalconfrontisdelaiglesia.jpg',
      previewUrl: '/assets/images-preview/plazaprincipalconfrontisdelaiglesia.jpg',
      thumbnailUrl: '/assets/thumbnails/plaza_frontis_iglesia.png',
      is360: true,
      address: t.businessesDemoAddress,
      schedule: t.businessesDemoSchedule,
      latitude: -6.153963,
      longitude: -79.716961,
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
    <div className="min-h-[100dvh] bg-[#161517] px-4 pt-5 pb-[calc(5.75rem+env(safe-area-inset-bottom))] text-[#F7F6F2] sm:px-6">
      <div className="mx-auto max-w-5xl">
        <header className="mb-5">
          <p className="text-xs font-bold tracking-[0.14em] text-[#f3cf1f] uppercase">
            Perú en 360° · {activeCity.name}
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#F7F6F2] sm:text-3xl">
            {t.businessesTitle}
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#C6C2CE]">
            {t.businessesSubtitle}
          </p>
        </header>

        {/* Category Filter Strip: shown once there is at least 1 active business */}
        {!loading && cityBusinesses.length > 0 && (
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
                    ? 'bg-[#f3cf1f] text-[#161517]'
                    : 'border border-[#34313A] bg-[#1F1E22] text-[#C6C2CE] hover:border-[#f3cf1f]/60 hover:text-[#F7F6F2]'
                }`}
              >
                {cat === 'all' ? t.businessesCatAll : categoryLabels[cat]}
              </button>
            ))}
          </div>
        )}

        {/* Listings or Interactive Visual Preview when directory has no businesses yet */}
        {loading ? (
          <div className="mb-8 rounded-2xl border border-[#34313A] bg-[#1F1E22] p-8 text-center text-sm text-[#C6C2CE] shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
            {t.loading360}
          </div>
        ) : cityBusinesses.length === 0 ? (
          <section className="mb-7 overflow-hidden rounded-2xl border border-[#F42B6E]/40 bg-[#1F1E22] shadow-[0_8px_24px_rgba(0,0,0,0.4)]">
            <div className="border-b border-[#34313A] bg-[#28262C] px-4 py-2.5 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#f3cf1f]">
                  <Sparkles size={14} className="text-[#f3cf1f]" />
                  {t.businessesDemoBadge}
                </span>
                <span className="text-xs font-medium text-[#C6C2CE]">
                  {t.businessesDemoNotice}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12">
              <button
                type="button"
                onClick={handleOpenDemoViewer}
                className="group relative block w-full overflow-hidden bg-[#161517] text-left md:col-span-5 cursor-pointer"
              >
                <img
                  src="/assets/thumbnails/plaza_frontis_iglesia.png"
                  alt={t.businessesDemoName}
                  className="h-52 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02] md:h-full md:min-h-[250px]"
                />
                <span className="pointer-events-none absolute top-3 right-3 inline-flex items-center gap-1 rounded-full border border-[#f3cf1f]/40 bg-[#161517]/85 px-2.5 py-0.5 text-[11px] font-bold text-[#f3cf1f] backdrop-blur-sm">
                  <Compass size={11} />
                  360°
                </span>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-[#161517]/90 via-[#161517]/40 to-transparent px-4 py-3 text-white">
                  <span className="flex items-center gap-1.5 text-xs font-bold">
                    <Compass size={14} className="text-[#f3cf1f]" />
                    {t.businessesDemoPreviewBtn}
                  </span>
                </div>
              </button>

              <div className="flex flex-col justify-between p-4 sm:p-5 md:col-span-7">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold tracking-wide text-[#f3cf1f]">
                      {t.businessesDemoCategory}
                    </span>
                    <span className="flex items-center gap-1 text-[#C6C2CE]">
                      <Clock size={12} className="shrink-0 text-[#948F9E]" />
                      {t.businessesDemoSchedule}
                    </span>
                  </div>

                  <h2 className="font-display mt-1.5 text-lg font-bold text-[#F7F6F2]">
                    {t.businessesDemoName}
                  </h2>
                  <p className="mt-1 flex items-center gap-1 text-xs text-[#C6C2CE]">
                    <MapPin size={13} className="shrink-0 text-[#f3cf1f]" />
                    <span>{t.businessesDemoAddress} · {activeCity.name}</span>
                  </p>
                  <p className="mt-2.5 text-[13px] leading-relaxed text-[#C6C2CE]">
                    {t.businessesDemoDesc}
                  </p>

                  <div className="mt-3 space-y-2">
                    <div className="flex items-start gap-2 rounded-xl border border-[#f3cf1f]/35 bg-[#f3cf1f]/10 px-3 py-2 text-xs font-semibold text-[#f3cf1f]">
                      <Tag size={13} className="mt-0.5 shrink-0 text-[#f3cf1f]" />
                      <span>{t.businessesDemoPromo}</span>
                    </div>
                    <div className="flex items-start gap-2 rounded-xl border border-[#34313A] bg-[#28262C] px-3 py-2 text-xs font-semibold text-[#F7F6F2]">
                      <Award size={13} className="mt-0.5 shrink-0 text-[#FF5412]" />
                      <span>{t.businessesDemoPassport}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-[#2A2830] pt-3.5">
                  <button
                    type="button"
                    onClick={handleOpenDemoViewer}
                    className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#34313A] bg-[#28262C] px-3 text-xs font-bold text-[#F7F6F2] transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#34313A] cursor-pointer"
                  >
                    <Compass size={15} className="text-[#f3cf1f]" />
                    <span>{t.businessesDemoPreviewBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openPlanModal('featured')}
                    className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-3 text-xs font-bold text-white transition-all hover:brightness-110 cursor-pointer"
                  >
                    <Store size={15} />
                    <span>{t.businessesDemoCTA}</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        ) : filteredBusinesses.length === 0 ? (
          <div className="mb-8 flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#34313A] bg-[#1F1E22] p-7 text-center shadow-[0_8px_24px_rgba(0,0,0,0.35)] sm:flex-row sm:justify-between sm:text-left">
            <div className="flex items-center gap-3">
              <Store size={24} className="shrink-0 text-[#f3cf1f]" />
              <p className="text-sm text-[#C6C2CE]">{t.businessesEmpty}</p>
            </div>
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className="shrink-0 rounded-xl bg-[#f3cf1f] px-4 py-2 text-xs font-bold text-[#161517] hover:bg-[#DFBC12] cursor-pointer"
            >
              {t.businessesFilterEmptyReset}
            </button>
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
                  className={`flex flex-col overflow-hidden rounded-2xl border bg-[#1F1E22] shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition-colors hover:border-[#f3cf1f]/60 ${
                    biz.planTier === 'tourist' ? 'border-[#f3cf1f]/60' : 'border-[#34313A]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenBusinessViewer(biz)}
                    className="group relative block w-full overflow-hidden bg-[#161517] text-left cursor-pointer"
                  >
                    <img
                      src={biz.imageDataUrl}
                      alt={biz.name}
                      className="h-56 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                    {has360 && (
                      <span className="pointer-events-none absolute top-3 right-3 inline-flex items-center gap-1 rounded-full border border-[#f3cf1f]/40 bg-[#161517]/85 px-2.5 py-0.5 text-[11px] font-bold text-[#f3cf1f] backdrop-blur-sm">
                        <Compass size={11} />
                        360°
                      </span>
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-[#161517]/90 via-[#161517]/40 to-transparent px-4 py-2.5 text-white">
                      <span className="flex items-center gap-1.5 text-xs font-semibold">
                        {has360 ? (
                          <Compass size={14} className="text-[#f3cf1f]" />
                        ) : (
                          <ImageIcon size={14} className="text-[#f3cf1f]" />
                        )}
                        {has360 ? t.view360 : t.businessesViewPhoto}
                      </span>
                      {biz.planTier === 'tourist' ? (
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-[#f3cf1f]">
                          <Award size={12} />
                          {t.businessesTouristBadge}
                        </span>
                      ) : biz.planTier === 'featured' ? (
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-white">
                          <Sparkles size={12} className="text-[#FF5412]" />
                          {t.businessesFeaturedBadge}
                        </span>
                      ) : null}
                    </div>
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold tracking-wide text-[#f3cf1f]">
                          {categoryLabels[biz.category]}
                        </span>
                        {biz.schedule && (
                          <span className="flex items-center gap-1 truncate text-[#C6C2CE]">
                            <Clock size={12} className="shrink-0 text-[#948F9E]" />
                            {biz.schedule}
                          </span>
                        )}
                      </div>

                      <h2 className="font-display mt-1 text-lg font-bold text-[#F7F6F2]">
                        {biz.name}
                      </h2>
                      <p className="mt-1 flex items-center gap-1 text-xs text-[#C6C2CE]">
                        <MapPin size={13} className="shrink-0 text-[#FF5412]" />
                        <span className="truncate">{biz.address}</span>
                      </p>
                      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#C6C2CE]">
                        {biz.description}
                      </p>

                      {biz.promoText && (
                        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#f3cf1f]/35 bg-[#f3cf1f]/10 px-3 py-2 text-xs font-semibold text-[#f3cf1f]">
                          <Tag size={13} className="mt-0.5 shrink-0 text-[#f3cf1f]" />
                          <span>{biz.promoText}</span>
                        </div>
                      )}

                      {biz.passportBenefit && (
                        <div className="mt-2 flex items-start gap-2 rounded-xl border border-[#34313A] bg-[#28262C] px-3 py-2 text-xs font-semibold text-[#F7F6F2]">
                          <Award size={13} className="mt-0.5 shrink-0 text-[#FF5412]" />
                          <span>{biz.passportBenefit}</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex gap-2 border-t border-[#2A2830] pt-3.5">
                      {cleanWa && (
                        <a
                          href={`https://wa.me/${cleanWa}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => handleWhatsappTap(biz)}
                          className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-3 text-xs font-bold text-white transition-all hover:brightness-110"
                        >
                          <MessageCircle size={15} />
                          <span>WhatsApp</span>
                        </a>
                      )}
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#34313A] bg-[#28262C] px-3 text-xs font-bold text-[#F7F6F2] transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#34313A]"
                      >
                        <Navigation size={15} className="text-[#f3cf1f]" />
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
        <section className="rounded-2xl border border-[#34313A] bg-[#1F1E22] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] sm:p-7">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.14em] text-[#f3cf1f] uppercase">
              {t.businessesAdvertiseTitle}
            </p>
            <h2 className="font-display mt-1 text-xl font-bold text-[#F7F6F2] sm:text-2xl">
              {t.businessesPlansHeading}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#C6C2CE]">
              {t.businessesPlansSubheading}
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
            {membershipPlans.map((plan) => (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 sm:p-6 ${
                  plan.dark
                    ? 'border-[#f3cf1f]/50 bg-[#161517] text-[#F7F6F2] shadow-[0_8px_24px_rgba(0,0,0,0.45)]'
                    : plan.highlighted
                      ? 'border-[#F42B6E]/60 bg-[#28262C] text-[#F7F6F2]'
                      : 'border-[#34313A] bg-[#28262C]/70 text-[#F7F6F2]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider ${
                        plan.dark ? 'text-[#f3cf1f]' : plan.highlighted ? 'text-[#FF5412]' : 'text-[#C6C2CE]'
                      }`}
                    >
                      {plan.tag}
                    </span>
                    {plan.badgeText && (
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          plan.dark
                            ? 'bg-[#f3cf1f] text-[#161517]'
                            : 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                        }`}
                      >
                        {plan.badgeText}
                      </span>
                    )}
                  </div>

                  <h3 className="font-display mt-2 text-xl font-bold leading-snug text-[#F7F6F2]">
                    {plan.title}
                  </h3>
                  <p
                    className={`mt-1 text-xs font-semibold leading-snug ${
                      plan.dark ? 'text-[#f3cf1f]' : 'text-[#FF5412]'
                    }`}
                  >
                    {plan.summary}
                  </p>
                  <p className="mt-2 text-[13px] leading-relaxed text-[#C6C2CE]">
                    {plan.desc}
                  </p>

                  <ul
                    className={`mt-4 space-y-2.5 border-t pt-4 ${
                      plan.dark
                        ? 'border-[#f3cf1f]/25'
                        : plan.highlighted
                          ? 'border-[#F42B6E]/30'
                          : 'border-[#34313A]'
                    }`}
                  >
                    {plan.perks.map((perk) => (
                      <li
                        key={perk}
                        className="flex items-start gap-2.5 text-[13px] leading-relaxed text-[#F7F6F2]"
                      >
                        <Check
                          size={15}
                          className={`mt-1 shrink-0 ${plan.dark ? 'text-[#f3cf1f]' : 'text-[#FF5412]'}`}
                        />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => openPlanModal(plan.id)}
                  className={`mt-6 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold transition-all cursor-pointer ${
                    plan.dark
                      ? 'bg-[#f3cf1f] text-[#161517] hover:bg-[#DFBC12]'
                      : plan.highlighted
                        ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white hover:brightness-110'
                        : 'border border-[#34313A] bg-[#1F1E22] text-[#F7F6F2] hover:border-[#f3cf1f]/60 hover:bg-[#34313A]'
                  }`}
                >
                  <Store
                    size={15}
                    className={
                      plan.dark
                        ? 'text-[#161517]'
                        : plan.highlighted
                          ? 'text-white'
                          : 'text-[#f3cf1f]'
                    }
                  />
                  <span>{t.businessesPlanCTA}</span>
                </button>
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

      {/* Quick Plan Request Modal */}
      {selectedPlanTier && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#161517]/80 p-3 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedPlanTier(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#34313A] bg-[#1F1E22] p-5 text-[#F7F6F2] shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#F7F6F2]">
                  {t.planModalTitle}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#C6C2CE]">
                  {t.planModalSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlanTier(null)}
                aria-label={t.closeLabel}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#28262C] text-[#C6C2CE] hover:bg-[#34313A] hover:text-[#F7F6F2] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {reqSuccess ? (
              <div className="mt-5 space-y-3">
                <div className="rounded-2xl border border-[#f3cf1f]/40 bg-[#f3cf1f]/10 p-4 text-center">
                  <CheckCircle2 size={28} className="mx-auto text-[#f3cf1f]" />
                  <p className="mt-2 text-sm font-bold text-[#F7F6F2]">
                    {t.planSuccessTitle} ({selectedPlanObj.title})
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#C6C2CE]">
                    {t.planSuccessDesc}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyPrefilledMsg()}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#f3cf1f]/40 bg-[#28262C] px-4 text-xs font-bold text-[#f3cf1f] hover:bg-[#34313A] cursor-pointer"
                >
                  <Copy size={14} />
                  <span>{copiedMsg ? t.planCopyMsgDone : t.planCopyMsgBtn}</span>
                </button>

                <a
                  href={inquiryMailtoUrl}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#34313A] bg-[#28262C] px-4 text-xs font-bold text-[#F7F6F2] hover:border-[#f3cf1f]/60 hover:bg-[#34313A]"
                >
                  <Mail size={14} className="text-[#f3cf1f]" />
                  <span>{t.planEmailBtn}</span>
                </a>

                <button
                  type="button"
                  onClick={() => setSelectedPlanTier(null)}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-sm font-bold text-white hover:brightness-110 cursor-pointer"
                >
                  {t.gotIt}
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleSubmitPlanRequest(e)}
                className="mt-4 space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold text-[#F7F6F2]">
                    {t.planSelectedLabel}
                  </label>
                  <div className="mt-1 grid grid-cols-3 gap-1.5 rounded-xl border border-[#34313A] bg-[#161517] p-1">
                    {membershipPlans.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPlanTier(p.id)}
                        className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                          selectedPlanTier === p.id
                            ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                            : 'text-[#C6C2CE] hover:text-[#F7F6F2]'
                        }`}
                      >
                        {p.title.replace('Plan ', '').replace(' Plan', '')}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#F7F6F2]">
                    {t.planBizNameLabel}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={reqBizName}
                    onChange={(e) => setReqBizName(e.target.value)}
                    placeholder={t.planBizNamePlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#34313A] bg-[#28262C] px-3 py-2 text-sm text-[#F7F6F2] placeholder:text-[#948F9E] focus:border-[#f3cf1f] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#F7F6F2]">
                    {t.planCategoryLabel}
                  </label>
                  <select
                    value={reqCategory}
                    onChange={(e) => setReqCategory(e.target.value as BusinessCategory)}
                    className="mt-1 w-full rounded-xl border border-[#34313A] bg-[#28262C] px-3 py-2 text-sm text-[#F7F6F2] focus:border-[#f3cf1f] focus:outline-none"
                  >
                    <option value="restaurant">{t.businessesCatRestaurant}</option>
                    <option value="lodging">{t.businessesCatLodging}</option>
                    <option value="crafts">{t.businessesCatCrafts}</option>
                    <option value="tours">{t.businessesCatTours}</option>
                    <option value="services">{t.businessesCatServices}</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#F7F6F2]">
                      {t.planContactNameLabel}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={reqContactName}
                      onChange={(e) => setReqContactName(e.target.value)}
                      placeholder={t.planContactNamePlaceholder}
                      className="mt-1 w-full rounded-xl border border-[#34313A] bg-[#28262C] px-3 py-2 text-sm text-[#F7F6F2] placeholder:text-[#948F9E] focus:border-[#f3cf1f] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#F7F6F2]">
                      {t.planWhatsappLabel}
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={30}
                      value={reqWhatsapp}
                      onChange={(e) => setReqWhatsapp(e.target.value)}
                      placeholder={t.planWhatsappPlaceholder}
                      className="mt-1 w-full rounded-xl border border-[#34313A] bg-[#28262C] px-3 py-2 text-sm text-[#F7F6F2] placeholder:text-[#948F9E] focus:border-[#f3cf1f] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#F7F6F2]">
                    {t.planNotesLabel}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={reqNotes}
                    onChange={(e) => setReqNotes(e.target.value)}
                    placeholder={t.planNotesPlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#34313A] bg-[#28262C] px-3 py-2 text-sm text-[#F7F6F2] placeholder:text-[#948F9E] focus:border-[#f3cf1f] focus:outline-none"
                  />
                </div>

                {reqError && (
                  <p className="rounded-xl border border-red-800/60 bg-red-950/60 px-3 py-2 text-xs font-medium text-red-300">
                    {reqError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={reqSubmitting}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-sm font-bold text-white transition-all hover:brightness-110 disabled:opacity-60 cursor-pointer"
                >
                  <Send size={16} />
                  <span>{reqSubmitting ? t.planSubmitting : t.planSubmitBtn}</span>
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyPrefilledMsg()}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#C6C2CE] hover:text-[#f3cf1f] cursor-pointer"
                  >
                    <Copy size={13} className="text-[#f3cf1f]" />
                    <span>{copiedMsg ? t.planCopyMsgDone : t.planCopyMsgBtn}</span>
                  </button>
                  <a
                    href={inquiryMailtoUrl}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#C6C2CE] hover:text-[#f3cf1f]"
                  >
                    <Mail size={13} className="text-[#f3cf1f]" />
                    <span>{t.planEmailBtn}</span>
                  </a>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
