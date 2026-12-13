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
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Store,
  Tag,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BusinessDetailModal } from '../components/BusinessDetailModal';
import { PanoramaModal, PanoramaModalItem } from '../components/PanoramaModal';
import { ResilientImage } from '../components/ResilientImage';
import { useAuth } from '../context/AuthContext';
import { getCityById, useAllCities } from '../data/cities';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../firebase';
import { uiText } from '../i18n/translations';
import type {
  BusinessCategory,
  BusinessPlanTier,
  BusinessRecord,
  Language,
} from '../types/app';
import { trackVisit } from '../utils/analytics';
import {
  getPlanTierRank,
  mapBusinessDoc,
  parseBusinessPlanTier,
} from '../utils/businesses';
import { loadBusinessesCache, saveBusinessesCache } from '../utils/offlineCache';

type BusinessesScreenProps = {
  lang: Language;
  activeCityId: string;
  onSelectCity?: (cityId: string) => void;
  highlightedBizId?: string;
};

export const BusinessesScreen: React.FC<BusinessesScreenProps> = ({
  lang,
  activeCityId,
  onSelectCity,
  highlightedBizId,
}) => {
  const { user } = useAuth();
  const t = uiText[lang];
  const allCities = useAllCities();
  const [cityFilter, setCityFilter] = useState<string>(activeCityId);
  const [searchQuery, setSearchQuery] = useState('');
  const [businesses, setBusinesses] = useState<BusinessRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState<'all' | BusinessCategory>('all');
  const [selectedBusiness, setSelectedBusiness] = useState<BusinessRecord | null>(null);
  const [viewerItem, setViewerItem] = useState<PanoramaModalItem | null>(null);
  const [activeHighlightId, setActiveHighlightId] = useState<string | null>(
    highlightedBizId || null
  );

  const activeCity = useMemo(
    () =>
      allCities.find((c) => c.id === (cityFilter === 'all' ? activeCityId : cityFilter)) ??
      getCityById(cityFilter === 'all' ? activeCityId : cityFilter),
    [allCities, cityFilter, activeCityId]
  );

  const cityNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of allCities) {
      map.set(c.id, c.shortName);
    }
    return map;
  }, [allCities]);

  useEffect(() => {
    setCityFilter(activeCityId === 'motupe' ? 'motupe' : activeCityId);
    setCategoryFilter('all');
  }, [activeCityId]);

  const autoOpenedBizRef = useRef<string | null>(null);

  useEffect(() => {
    if (!highlightedBizId) {
      autoOpenedBizRef.current = null;
      return;
    }
    setCategoryFilter('all');
    setCityFilter('motupe');
    setActiveHighlightId(highlightedBizId);

    if (businesses.length > 0 && autoOpenedBizRef.current !== highlightedBizId) {
      const matched = businesses.find((b) => b.id === highlightedBizId);
      if (matched) {
        autoOpenedBizRef.current = highlightedBizId;
        setSelectedBusiness(matched);
        void trackVisit({
          screen: 'businesses',
          placeId: `biz_view_${matched.id}`,
          lang,
          user,
        });
      }
    }

    const timer = window.setTimeout(() => {
      const target = document.querySelector<HTMLElement>(
        `[data-biz-id="${CSS.escape(highlightedBizId)}"]`
      );
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 180);
    const fadeTimer = window.setTimeout(() => {
      setActiveHighlightId((prev) => (prev === highlightedBizId ? null : prev));
    }, 4500);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(fadeTimer);
    };
  }, [highlightedBizId, businesses, lang, user]);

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
    setLoadError(false);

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
        setLoadError(false);
        void saveBusinessesCache(items);
      },
      () => {
        setLoading(false);
        setLoadError(true);
      }
    );
    return () => {
      active = false;
      unsub();
    };
  }, [retryTick]);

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
    () =>
      businesses.filter(
        (b) =>
          (b.cityId || 'motupe') === 'motupe' ||
          (highlightedBizId && b.id === highlightedBizId)
      ),
    [businesses, highlightedBizId]
  );

  const filteredBusinesses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cityBusinesses.filter((b) => {
      if (categoryFilter !== 'all' && b.category !== categoryFilter) return false;
      if (!q) return true;
      const cityLabel = (cityNameById.get(b.cityId || 'motupe') || '').toLowerCase();
      return (
        b.name.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q) ||
        b.address.toLowerCase().includes(q) ||
        categoryLabels[b.category].toLowerCase().includes(q) ||
        cityLabel.includes(q)
      );
    });
  }, [cityBusinesses, categoryFilter, searchQuery, cityNameById, categoryLabels]);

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
    setSelectedBusiness(biz);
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
    <div className="min-h-[100dvh] bg-[#F7F6F2] px-4 pt-5 pb-[calc(5.75rem+env(safe-area-inset-bottom))] text-[#161517] dark:bg-[#161517] dark:text-[#F7F6F2] sm:px-6">
      <div className="mx-auto max-w-5xl">
        <header className="mb-4">
          <p className="text-xs font-bold tracking-[0.14em] text-[#D92D4C] uppercase dark:text-[#f3cf1f]">
            Perú en 360° · {cityFilter === 'all' ? t.cityFilterAll : activeCity.name}
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#161517] dark:text-[#F7F6F2] sm:text-3xl">
            {t.businessesTitle}
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
            {t.businessesSubtitle}
          </p>
        </header>

        {/* Motupe-only guard when user somehow navigates to #/businesses under another active city */}
        {activeCityId !== 'motupe' && !highlightedBizId ? (
          <div className="mb-8 flex flex-col items-center justify-center gap-4 rounded-2xl border border-[#E2DFE7] bg-white p-8 text-center shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF5412] to-[#F42B6E] text-white">
              <Store size={24} />
            </div>
            <div className="max-w-md">
              <h2 className="font-display text-lg font-bold text-[#161517] dark:text-[#F7F6F2]">
                {t.businessesMotupeOnlyTitle}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                {t.businessesMotupeOnlyDesc}
              </p>
            </div>
            {onSelectCity && (
              <button
                type="button"
                onClick={() => onSelectCity('motupe')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-5 text-sm font-bold text-white shadow-[0_6px_18px_rgba(244,43,110,0.28)] transition-all hover:brightness-110 cursor-pointer"
              >
                <MapPin size={15} />
                <span>{t.businessesGoToMotupe}</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Search */}
            <div className="mb-4">
              <div className="relative">
                <Search
                  size={17}
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#6F6A7A] dark:text-[#948F9E]"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.businessesSearchPlaceholder}
                  className="w-full rounded-2xl border border-[#E2DFE7] bg-white py-3 pr-10 pl-10 text-sm text-[#161517] shadow-[0_6px_20px_rgba(22,21,23,0.06)] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:shadow-[0_8px_24px_rgba(0,0,0,0.32)] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-[#6F6A7A] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C] cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>

        {/* Category Filter Strip */}
        {!loading && businesses.length > 0 && (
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
                    : 'border border-[#E2DFE7] bg-white text-[#4A4752] hover:border-[#FF5412]/60 hover:text-[#161517] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2]'
                }`}
              >
                {cat === 'all' ? t.businessesCatAll : categoryLabels[cat]}
              </button>
            ))}
          </div>
        )}

        {/* Listings, Offline Retry Banner, or Interactive Visual Preview */}
        {loading ? (
          <div className="mb-8 rounded-2xl border border-[#E2DFE7] bg-white p-8 text-center text-sm text-[#4A4752] shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
            {t.loading360}
          </div>
        ) : loadError && businesses.length === 0 ? (
          <div className="mb-8 flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#E2DFE7] bg-white p-8 text-center shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
            <WifiOff size={32} className="text-[#FF5412] dark:text-[#f3cf1f]" />
            <div>
              <p className="font-display text-base font-bold text-[#161517] dark:text-[#F7F6F2]">
                {t.dataLoadError}
              </p>
              <p className="mt-1 text-xs text-[#4A4752] dark:text-[#C6C2CE]">
                {t.offlineRetryHint}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRetryTick((n) => n + 1)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-xs font-bold text-white transition-all hover:brightness-110 cursor-pointer"
            >
              <RefreshCw size={14} />
              <span>{t.retryLabel}</span>
            </button>
          </div>
        ) : cityBusinesses.length === 0 ? (
          <section className="mb-7 overflow-hidden rounded-2xl border border-[#F42B6E]/40 bg-white shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:bg-[#1F1E22] dark:shadow-[0_8px_24px_rgba(0,0,0,0.4)]">
            <div className="border-b border-[#E2DFE7] bg-[#EFECE6] px-4 py-2.5 dark:border-[#34313A] dark:bg-[#28262C] sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9E7B00] dark:text-[#f3cf1f]">
                  <Sparkles size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                  {t.businessesDemoBadge}
                </span>
                <span className="text-xs font-medium text-[#4A4752] dark:text-[#C6C2CE]">
                  {t.businessesDemoNotice}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12">
              <div
                role="button"
                tabIndex={0}
                onClick={handleOpenDemoViewer}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenDemoViewer();
                  }
                }}
                className="group relative block h-52 w-full overflow-hidden bg-[#161517] text-left md:col-span-5 md:h-full md:min-h-[250px] cursor-pointer"
              >
                <ResilientImage
                  src="/assets/thumbnails/plaza_frontis_iglesia.png"
                  alt={t.businessesDemoName}
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  retryLabel={t.retryLabel}
                  errorLabel={t.imageLoadError}
                  insideInteractive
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
              </div>

              <div className="flex flex-col justify-between p-4 sm:p-5 md:col-span-7">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold tracking-wide text-[#D92D4C] dark:text-[#f3cf1f]">
                      {t.businessesDemoCategory}
                    </span>
                    <span className="flex items-center gap-1 text-[#4A4752] dark:text-[#C6C2CE]">
                      <Clock size={12} className="shrink-0 text-[#6F6A7A] dark:text-[#948F9E]" />
                      {t.businessesDemoSchedule}
                    </span>
                  </div>

                  <h2 className="font-display mt-1.5 text-lg font-bold text-[#161517] dark:text-[#F7F6F2]">
                    {t.businessesDemoName}
                  </h2>
                  <p className="mt-1 flex items-center gap-1 text-xs text-[#4A4752] dark:text-[#C6C2CE]">
                    <MapPin size={13} className="shrink-0 text-[#FF5412] dark:text-[#f3cf1f]" />
                    <span>{t.businessesDemoAddress} · {activeCity.name}</span>
                  </p>
                  <p className="mt-2.5 text-[13px] leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                    {t.businessesDemoDesc}
                  </p>

                  <div className="mt-3 space-y-2">
                    <div className="flex items-start gap-2 rounded-xl border border-[#E5BD0F] bg-[#FFF7DF] px-3 py-2 text-xs font-semibold text-[#785C00] dark:border-[#f3cf1f]/35 dark:bg-[#f3cf1f]/10 dark:text-[#f3cf1f]">
                      <Tag size={13} className="mt-0.5 shrink-0 text-[#9E7B00] dark:text-[#f3cf1f]" />
                      <span>{t.businessesDemoPromo}</span>
                    </div>
                    <div className="flex items-start gap-2 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-3 py-2 text-xs font-semibold text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]">
                      <Award size={13} className="mt-0.5 shrink-0 text-[#FF5412]" />
                      <span>{t.businessesDemoPassport}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-[#ECE8F0] pt-3.5 dark:border-[#2A2830]">
                  <button
                    type="button"
                    onClick={handleOpenDemoViewer}
                    className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-3 text-xs font-bold text-[#161517] transition-colors hover:border-[#FF5412]/60 hover:bg-[#E5E0D6] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#34313A] cursor-pointer"
                  >
                    <Compass size={15} className="text-[#FF5412] dark:text-[#f3cf1f]" />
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
          <div className="mb-8 flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#E2DFE7] bg-white p-7 text-center shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)] sm:flex-row sm:justify-between sm:text-left">
            <div className="flex items-center gap-3">
              <Store size={24} className="shrink-0 text-[#FF5412] dark:text-[#f3cf1f]" />
              <p className="text-sm text-[#4A4752] dark:text-[#C6C2CE]">{t.businessesEmpty}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setSearchQuery('');
              }}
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
              const isHighlighted = activeHighlightId === biz.id;
              const cityLabel = cityNameById.get(biz.cityId || 'motupe') || 'Motupe';

              return (
                <article
                  key={biz.id}
                  data-biz-id={biz.id}
                  className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-[0_6px_20px_rgba(22,21,23,0.06)] transition-all hover:border-[#FF5412]/60 dark:bg-[#1F1E22] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)] dark:hover:border-[#f3cf1f]/60 ${
                    isHighlighted
                      ? 'border-[#f3cf1f] ring-2 ring-[#f3cf1f] shadow-[0_0_0_4px_rgba(243,207,31,0.22)]'
                      : biz.planTier === 'tourist'
                        ? 'border-[#E5BD0F] dark:border-[#f3cf1f]/60'
                        : 'border-[#E2DFE7] dark:border-[#34313A]'
                  }`}
                >
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => handleOpenBusinessViewer(biz)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenBusinessViewer(biz);
                      }
                    }}
                    className="group relative block h-56 w-full overflow-hidden bg-[#161517] text-left cursor-pointer"
                  >
                    <ResilientImage
                      src={biz.imageDataUrl}
                      alt={biz.name}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                      retryLabel={t.retryLabel}
                      errorLabel={t.imageLoadError}
                      insideInteractive
                    />
                    {cityFilter === 'all' && (
                      <span className="pointer-events-none absolute top-3 left-3 z-10 rounded-full border border-white/15 bg-[#161517]/80 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-md">
                        {cityLabel}
                      </span>
                    )}
                    {has360 && (
                      <span className="pointer-events-none absolute top-3 right-3 z-10 inline-flex items-center gap-1 rounded-full border border-[#f3cf1f]/40 bg-[#161517]/85 px-2.5 py-0.5 text-[11px] font-bold text-[#f3cf1f] backdrop-blur-sm">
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
                        {t.businessViewDetailsLabel}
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
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold tracking-wide text-[#D92D4C] dark:text-[#f3cf1f]">
                          {categoryLabels[biz.category]}
                        </span>
                        {biz.schedule && (
                          <span className="flex items-center gap-1 truncate text-[#4A4752] dark:text-[#C6C2CE]">
                            <Clock size={12} className="shrink-0 text-[#6F6A7A] dark:text-[#948F9E]" />
                            {biz.schedule}
                          </span>
                        )}
                      </div>

                      <h2 className="font-display mt-1 text-lg font-bold text-[#161517] dark:text-[#F7F6F2]">
                        {biz.name}
                      </h2>
                      <p className="mt-1 flex items-center gap-1 text-xs text-[#4A4752] dark:text-[#C6C2CE]">
                        <MapPin size={13} className="shrink-0 text-[#FF5412]" />
                        <span className="truncate">{biz.address}</span>
                      </p>
                      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                        {biz.description}
                      </p>

                      {biz.promoText && (
                        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#E5BD0F] bg-[#FFF7DF] px-3 py-2 text-xs font-semibold text-[#785C00] dark:border-[#f3cf1f]/35 dark:bg-[#f3cf1f]/10 dark:text-[#f3cf1f]">
                          <Tag size={13} className="mt-0.5 shrink-0 text-[#9E7B00] dark:text-[#f3cf1f]" />
                          <span>{biz.promoText}</span>
                        </div>
                      )}

                      {biz.passportBenefit && (
                        <div className="mt-2 flex items-start gap-2 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-3 py-2 text-xs font-semibold text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]">
                          <Award size={13} className="mt-0.5 shrink-0 text-[#FF5412]" />
                          <span>{biz.passportBenefit}</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex gap-2 border-t border-[#ECE8F0] pt-3.5 dark:border-[#2A2830]">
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
                        onClick={() =>
                          void trackVisit({
                            screen: 'businesses',
                            placeId: `biz_dir_${biz.id}`,
                            lang,
                            user,
                          })
                        }
                        className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-3 text-xs font-bold text-[#161517] transition-colors hover:border-[#FF5412]/60 hover:bg-[#E5E0D6] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#34313A]"
                      >
                        <Navigation size={15} className="text-[#FF5412] dark:text-[#f3cf1f]" />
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
        <section className="rounded-2xl border border-[#E2DFE7] bg-white p-5 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)] sm:p-7">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.14em] text-[#D92D4C] uppercase dark:text-[#f3cf1f]">
              {t.businessesAdvertiseTitle}
            </p>
            <h2 className="font-display mt-1 text-xl font-bold text-[#161517] dark:text-[#F7F6F2] sm:text-2xl">
              {t.businessesPlansHeading}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
              {t.businessesPlansSubheading}
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
            {membershipPlans.map((plan) => (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 sm:p-6 ${
                  plan.dark
                    ? 'border-[#f3cf1f] bg-[#161517] text-[#F7F6F2] shadow-[0_10px_28px_rgba(22,21,23,0.22)] dark:border-[#f3cf1f]/50 dark:shadow-[0_8px_24px_rgba(0,0,0,0.45)]'
                    : plan.highlighted
                      ? 'border-[#F42B6E]/60 bg-[#FFF5F2] text-[#161517] dark:bg-[#28262C] dark:text-[#F7F6F2]'
                      : 'border-[#E2DFE7] bg-[#F7F6F2] text-[#161517] dark:border-[#34313A] dark:bg-[#28262C]/70 dark:text-[#F7F6F2]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider ${
                        plan.dark
                          ? 'text-[#f3cf1f]'
                          : plan.highlighted
                            ? 'text-[#D92D4C] dark:text-[#FF5412]'
                            : 'text-[#4A4752] dark:text-[#C6C2CE]'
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

                  <h3
                    className={`font-display mt-2 text-xl font-bold leading-snug ${
                      plan.dark ? 'text-[#F7F6F2]' : 'text-[#161517] dark:text-[#F7F6F2]'
                    }`}
                  >
                    {plan.title}
                  </h3>
                  <p
                    className={`mt-1 text-xs font-semibold leading-snug ${
                      plan.dark ? 'text-[#f3cf1f]' : 'text-[#D92D4C] dark:text-[#FF5412]'
                    }`}
                  >
                    {plan.summary}
                  </p>
                  <p
                    className={`mt-2 text-[13px] leading-relaxed ${
                      plan.dark ? 'text-[#C6C2CE]' : 'text-[#4A4752] dark:text-[#C6C2CE]'
                    }`}
                  >
                    {plan.desc}
                  </p>

                  <ul
                    className={`mt-4 space-y-2.5 border-t pt-4 ${
                      plan.dark
                        ? 'border-[#f3cf1f]/25'
                        : plan.highlighted
                          ? 'border-[#F42B6E]/30'
                          : 'border-[#E2DFE7] dark:border-[#34313A]'
                    }`}
                  >
                    {plan.perks.map((perk) => (
                      <li
                        key={perk}
                        className={`flex items-start gap-2.5 text-[13px] leading-relaxed ${
                          plan.dark ? 'text-[#F7F6F2]' : 'text-[#161517] dark:text-[#F7F6F2]'
                        }`}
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
                        : 'border border-[#E2DFE7] bg-white text-[#161517] hover:border-[#FF5412]/60 hover:bg-[#EFECE6] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#34313A]'
                  }`}
                >
                  <Store
                    size={15}
                    className={
                      plan.dark
                        ? 'text-[#161517]'
                        : plan.highlighted
                          ? 'text-white'
                          : 'text-[#FF5412] dark:text-[#f3cf1f]'
                    }
                  />
                  <span>{t.businessesPlanCTA}</span>
                </button>
              </div>
            ))}
          </div>
        </section>
          </>
        )}
      </div>

      <BusinessDetailModal
        business={selectedBusiness}
        onClose={() => setSelectedBusiness(null)}
        lang={lang}
      />

      <PanoramaModal
        item={viewerItem}
        onClose={() => setViewerItem(null)}
        lang={lang}
      />

      {/* Quick Plan Request Modal */}
      {selectedPlanTier && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#161517]/75 p-3 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedPlanTier(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#E2DFE7] bg-white p-5 text-[#161517] shadow-2xl dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#161517] dark:text-[#F7F6F2]">
                  {t.planModalTitle}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                  {t.planModalSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlanTier(null)}
                aria-label={t.closeLabel}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EFECE6] text-[#4A4752] hover:bg-[#E5E0D6] hover:text-[#161517] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:bg-[#34313A] dark:hover:text-[#F7F6F2] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {reqSuccess ? (
              <div className="mt-5 space-y-3">
                <div className="rounded-2xl border border-[#E5BD0F] bg-[#FFF7DF] p-4 text-center dark:border-[#f3cf1f]/40 dark:bg-[#f3cf1f]/10">
                  <CheckCircle2 size={28} className="mx-auto text-[#9E7B00] dark:text-[#f3cf1f]" />
                  <p className="mt-2 text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                    {t.planSuccessTitle} ({selectedPlanObj.title})
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                    {t.planSuccessDesc}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyPrefilledMsg()}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#E5BD0F] bg-[#FFF7DF] px-4 text-xs font-bold text-[#785C00] hover:bg-[#FCEFB8] dark:border-[#f3cf1f]/40 dark:bg-[#28262C] dark:text-[#f3cf1f] dark:hover:bg-[#34313A] cursor-pointer"
                >
                  <Copy size={14} />
                  <span>{copiedMsg ? t.planCopyMsgDone : t.planCopyMsgBtn}</span>
                </button>

                <a
                  href={inquiryMailtoUrl}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-4 text-xs font-bold text-[#161517] hover:border-[#FF5412]/60 hover:bg-[#E5E0D6] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#34313A]"
                >
                  <Mail size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />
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
                  <label className="block text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
                    {t.planSelectedLabel}
                  </label>
                  <div className="mt-1 grid grid-cols-3 gap-1.5 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] p-1 dark:border-[#34313A] dark:bg-[#161517]">
                    {membershipPlans.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPlanTier(p.id)}
                        className={`rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                          selectedPlanTier === p.id
                            ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                            : 'text-[#4A4752] hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:text-[#F7F6F2]'
                        }`}
                      >
                        {p.title.replace('Plan ', '').replace(' Plan', '')}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
                    {t.planBizNameLabel}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={reqBizName}
                    onChange={(e) => setReqBizName(e.target.value)}
                    placeholder={t.planBizNamePlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-sm text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
                    {t.planCategoryLabel}
                  </label>
                  <select
                    value={reqCategory}
                    onChange={(e) => setReqCategory(e.target.value as BusinessCategory)}
                    className="mt-1 w-full rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-sm text-[#161517] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:focus:border-[#f3cf1f]"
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
                    <label className="block text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
                      {t.planContactNameLabel}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={reqContactName}
                      onChange={(e) => setReqContactName(e.target.value)}
                      placeholder={t.planContactNamePlaceholder}
                      className="mt-1 w-full rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-sm text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
                      {t.planWhatsappLabel}
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={30}
                      value={reqWhatsapp}
                      onChange={(e) => setReqWhatsapp(e.target.value)}
                      placeholder={t.planWhatsappPlaceholder}
                      className="mt-1 w-full rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-sm text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
                    {t.planNotesLabel}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={reqNotes}
                    onChange={(e) => setReqNotes(e.target.value)}
                    placeholder={t.planNotesPlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-sm text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                  />
                </div>

                {reqError && (
                  <p className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-800/60 dark:bg-red-950/60 dark:text-red-300">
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
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#4A4752] hover:text-[#FF5412] dark:text-[#C6C2CE] dark:hover:text-[#f3cf1f] cursor-pointer"
                  >
                    <Copy size={13} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                    <span>{copiedMsg ? t.planCopyMsgDone : t.planCopyMsgBtn}</span>
                  </button>
                  <a
                    href={inquiryMailtoUrl}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#4A4752] hover:text-[#FF5412] dark:text-[#C6C2CE] dark:hover:text-[#f3cf1f]"
                  >
                    <Mail size={13} className="text-[#FF5412] dark:text-[#f3cf1f]" />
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
