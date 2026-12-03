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
    <div className="min-h-[100dvh] bg-[#FAF9F6] px-4 pt-5 pb-[calc(5.75rem+env(safe-area-inset-bottom))] text-[#1C1917] sm:px-6">
      <div className="mx-auto max-w-5xl">
        <header className="mb-5">
          <p className="text-xs font-bold tracking-[0.14em] text-[#F97316] uppercase">
            Perú en 360° · {activeCity.name}
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
            {t.businessesTitle}
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#57534E]">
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
                    ? 'bg-[#1C1917] text-white'
                    : 'border border-[#E7E5E4] bg-white text-[#57534E] hover:border-[#FDBA74] hover:text-[#1C1917]'
                }`}
              >
                {cat === 'all' ? t.businessesCatAll : categoryLabels[cat]}
              </button>
            ))}
          </div>
        )}

        {/* Listings or Interactive Visual Preview when directory has no businesses yet */}
        {loading ? (
          <div className="mb-8 rounded-2xl border border-[#E7E5E4] bg-white p-8 text-center text-sm text-[#57534E] shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
            {t.loading360}
          </div>
        ) : cityBusinesses.length === 0 ? (
          <section className="mb-7 overflow-hidden rounded-2xl border border-[#FDBA74] bg-white shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
            <div className="border-b border-[#E7E5E4] bg-[#FFF7ED] px-4 py-2.5 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#EA580C]">
                  <Sparkles size={14} className="text-[#F97316]" />
                  {t.businessesDemoBadge}
                </span>
                <span className="text-xs font-medium text-[#57534E]">
                  {t.businessesDemoNotice}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12">
              <button
                type="button"
                onClick={handleOpenDemoViewer}
                className="group relative block w-full overflow-hidden bg-[#1C1917] text-left md:col-span-5 cursor-pointer"
              >
                <img
                  src="/assets/thumbnails/plaza_frontis_iglesia.png"
                  alt={t.businessesDemoName}
                  className="h-52 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02] md:h-full md:min-h-[250px]"
                />
                <span className="pointer-events-none absolute top-3 right-3 inline-flex items-center gap-1 rounded-full border border-[#FDBA74] bg-[#FFF7ED] px-2.5 py-0.5 text-[11px] font-bold text-[#EA580C]">
                  <Compass size={11} />
                  360°
                </span>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-[#1C1917]/85 via-[#1C1917]/35 to-transparent px-4 py-3 text-white">
                  <span className="flex items-center gap-1.5 text-xs font-bold">
                    <Compass size={14} className="text-[#F97316]" />
                    {t.businessesDemoPreviewBtn}
                  </span>
                </div>
              </button>

              <div className="flex flex-col justify-between p-4 sm:p-5 md:col-span-7">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold tracking-wide text-[#EA580C]">
                      {t.businessesDemoCategory}
                    </span>
                    <span className="flex items-center gap-1 text-[#57534E]">
                      <Clock size={12} className="shrink-0 text-[#78716C]" />
                      {t.businessesDemoSchedule}
                    </span>
                  </div>

                  <h2 className="font-display mt-1.5 text-lg font-bold text-[#1C1917]">
                    {t.businessesDemoName}
                  </h2>
                  <p className="mt-1 flex items-center gap-1 text-xs text-[#57534E]">
                    <MapPin size={13} className="shrink-0 text-[#F97316]" />
                    <span>{t.businessesDemoAddress} · {activeCity.name}</span>
                  </p>
                  <p className="mt-2.5 text-[13px] leading-relaxed text-[#292524]">
                    {t.businessesDemoDesc}
                  </p>

                  <div className="mt-3 space-y-2">
                    <div className="flex items-start gap-2 rounded-xl border border-[#FDBA74]/60 bg-[#FFF7ED] px-3 py-2 text-xs font-semibold text-[#EA580C]">
                      <Tag size={13} className="mt-0.5 shrink-0 text-[#F97316]" />
                      <span>{t.businessesDemoPromo}</span>
                    </div>
                    <div className="flex items-start gap-2 rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-3 py-2 text-xs font-semibold text-[#1C1917]">
                      <Award size={13} className="mt-0.5 shrink-0 text-[#F97316]" />
                      <span>{t.businessesDemoPassport}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-[#E7E5E4] pt-3.5">
                  <button
                    type="button"
                    onClick={handleOpenDemoViewer}
                    className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-3 text-xs font-bold text-[#1C1917] transition-colors hover:border-[#FDBA74] hover:bg-[#FFF7ED] cursor-pointer"
                  >
                    <Compass size={15} className="text-[#F97316]" />
                    <span>{t.businessesDemoPreviewBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openPlanModal('featured')}
                    className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#EA580C] px-3 text-xs font-bold text-white transition-colors hover:bg-[#C2410C] cursor-pointer"
                  >
                    <Store size={15} />
                    <span>{t.businessesDemoCTA}</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        ) : filteredBusinesses.length === 0 ? (
          <div className="mb-8 flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#E7E5E4] bg-white p-7 text-center shadow-[0_8px_24px_rgba(28,25,23,0.06)] sm:flex-row sm:justify-between sm:text-left">
            <div className="flex items-center gap-3">
              <Store size={24} className="shrink-0 text-[#F97316]" />
              <p className="text-sm text-[#57534E]">{t.businessesEmpty}</p>
            </div>
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className="shrink-0 rounded-xl bg-[#1C1917] px-4 py-2 text-xs font-bold text-white hover:bg-[#292524] cursor-pointer"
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
                  className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-[0_8px_24px_rgba(28,25,23,0.06)] transition-colors hover:border-[#FDBA74] ${
                    biz.planTier === 'tourist' ? 'border-[#FDBA74]' : 'border-[#E7E5E4]'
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
            <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
              {t.businessesPlansSubheading}
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
            {membershipPlans.map((plan) => (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 sm:p-6 ${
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
                        plan.dark ? 'text-[#FDBA74]' : 'text-[#C2410C]'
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

                  <h3 className="font-display mt-2 text-xl font-bold leading-snug">
                    {plan.title}
                  </h3>
                  <p
                    className={`mt-1 text-xs font-semibold leading-snug ${
                      plan.dark ? 'text-[#FDBA74]' : 'text-[#EA580C]'
                    }`}
                  >
                    {plan.summary}
                  </p>
                  <p
                    className={`mt-2 text-[13px] leading-relaxed ${
                      plan.dark ? 'text-white/90' : 'text-[#292524]'
                    }`}
                  >
                    {plan.desc}
                  </p>

                  <ul
                    className={`mt-4 space-y-2.5 border-t pt-4 ${
                      plan.dark
                        ? 'border-white/15'
                        : plan.highlighted
                          ? 'border-[#FDBA74]/60'
                          : 'border-[#E7E5E4]'
                    }`}
                  >
                    {plan.perks.map((perk) => (
                      <li
                        key={perk}
                        className={`flex items-start gap-2.5 text-[13px] leading-relaxed ${
                          plan.dark ? 'text-white/95' : 'text-[#292524]'
                        }`}
                      >
                        <Check
                          size={15}
                          className="mt-1 shrink-0 text-[#F97316]"
                        />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => openPlanModal(plan.id)}
                  className={`mt-6 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors cursor-pointer ${
                    plan.dark
                      ? 'bg-[#EA580C] text-white hover:bg-[#C2410C]'
                      : plan.highlighted
                        ? 'bg-[#1C1917] text-white hover:bg-[#292524]'
                        : 'border border-[#E7E5E4] bg-white text-[#1C1917] hover:border-[#FDBA74] hover:bg-white'
                  }`}
                >
                  <Store
                    size={15}
                    className={plan.dark || plan.highlighted ? 'text-white' : 'text-[#F97316]'}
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
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#1C1917]/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedPlanTier(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#E7E5E4] bg-white p-5 shadow-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#1C1917]">
                  {t.planModalTitle}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
                  {t.planModalSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlanTier(null)}
                aria-label={t.closeLabel}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FAF9F6] text-[#57534E] hover:bg-[#FFF7ED] hover:text-[#1C1917] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {reqSuccess ? (
              <div className="mt-5 space-y-3">
                <div className="rounded-2xl border border-[#FDBA74] bg-[#FFF7ED] p-4 text-center">
                  <CheckCircle2 size={28} className="mx-auto text-[#EA580C]" />
                  <p className="mt-2 text-sm font-bold text-[#1C1917]">
                    {t.planSuccessTitle} ({selectedPlanObj.title})
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
                    {t.planSuccessDesc}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyPrefilledMsg()}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#FDBA74] bg-[#FFF7ED] px-4 text-xs font-bold text-[#EA580C] hover:bg-[#FFEDD5] cursor-pointer"
                >
                  <Copy size={14} />
                  <span>{copiedMsg ? t.planCopyMsgDone : t.planCopyMsgBtn}</span>
                </button>

                <a
                  href={inquiryMailtoUrl}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-4 text-xs font-bold text-[#1C1917] hover:border-[#FDBA74] hover:bg-[#FFF7ED]"
                >
                  <Mail size={14} className="text-[#F97316]" />
                  <span>{t.planEmailBtn}</span>
                </a>

                <button
                  type="button"
                  onClick={() => setSelectedPlanTier(null)}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#1C1917] text-sm font-bold text-white hover:bg-[#292524] cursor-pointer"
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
                  <label className="block text-xs font-semibold text-[#1C1917]">
                    {t.planSelectedLabel}
                  </label>
                  <div className="mt-1 grid grid-cols-3 gap-1.5 rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] p-1">
                    {membershipPlans.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPlanTier(p.id)}
                        className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                          selectedPlanTier === p.id
                            ? 'bg-[#EA580C] text-white'
                            : 'text-[#57534E] hover:text-[#1C1917]'
                        }`}
                      >
                        {p.title.replace('Plan ', '').replace(' Plan', '')}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1C1917]">
                    {t.planBizNameLabel}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={reqBizName}
                    onChange={(e) => setReqBizName(e.target.value)}
                    placeholder={t.planBizNamePlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#78716C] focus:border-[#F97316] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1C1917]">
                    {t.planCategoryLabel}
                  </label>
                  <select
                    value={reqCategory}
                    onChange={(e) => setReqCategory(e.target.value as BusinessCategory)}
                    className="mt-1 w-full rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-3 py-2 text-sm text-[#1C1917] focus:border-[#F97316] focus:bg-white focus:outline-none"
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
                    <label className="block text-xs font-semibold text-[#1C1917]">
                      {t.planContactNameLabel}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={reqContactName}
                      onChange={(e) => setReqContactName(e.target.value)}
                      placeholder={t.planContactNamePlaceholder}
                      className="mt-1 w-full rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#78716C] focus:border-[#F97316] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#1C1917]">
                      {t.planWhatsappLabel}
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={30}
                      value={reqWhatsapp}
                      onChange={(e) => setReqWhatsapp(e.target.value)}
                      placeholder={t.planWhatsappPlaceholder}
                      className="mt-1 w-full rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#78716C] focus:border-[#F97316] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1C1917]">
                    {t.planNotesLabel}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={reqNotes}
                    onChange={(e) => setReqNotes(e.target.value)}
                    placeholder={t.planNotesPlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#78716C] focus:border-[#F97316] focus:bg-white focus:outline-none"
                  />
                </div>

                {reqError && (
                  <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {reqError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={reqSubmitting}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-4 text-sm font-bold text-white transition-colors hover:bg-[#C2410C] disabled:opacity-60 cursor-pointer"
                >
                  <Send size={16} />
                  <span>{reqSubmitting ? t.planSubmitting : t.planSubmitBtn}</span>
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyPrefilledMsg()}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#57534E] hover:text-[#EA580C] cursor-pointer"
                  >
                    <Copy size={13} className="text-[#F97316]" />
                    <span>{copiedMsg ? t.planCopyMsgDone : t.planCopyMsgBtn}</span>
                  </button>
                  <a
                    href={inquiryMailtoUrl}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#57534E] hover:text-[#EA580C]"
                  >
                    <Mail size={13} className="text-[#F97316]" />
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
