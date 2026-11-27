import {
  collection,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Clock,
  Compass,
  MapPin,
  MessageCircle,
  Navigation,
  Sparkles,
  Store,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { PanoramaModal, PanoramaModalItem } from '../components/PanoramaModal';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Language, uiText } from '../i18n/translations';
import { loadBusinessesCache, saveBusinessesCache } from '../utils/offlineCache';

export type BusinessCategory = 'restaurant' | 'lodging' | 'crafts' | 'tours' | 'services';

export type BusinessRecord = {
  id: string;
  name: string;
  category: BusinessCategory;
  description: string;
  address: string;
  whatsapp: string;
  schedule: string;
  latitude: number;
  longitude: number;
  imageDataUrl: string;
  planTier: 'featured' | 'standard';
  status: 'active' | 'paused';
  membershipExpiresAtMs: number;
};

type BusinessesScreenProps = {
  lang: Language;
};

function mapBusinessDoc(docSnap: {
  id: string;
  data: () => Record<string, unknown>;
}): BusinessRecord {
  const data = docSnap.data();
  const rawCategory = String(data.category ?? 'restaurant');
  const category: BusinessCategory =
    rawCategory === 'lodging' ||
    rawCategory === 'crafts' ||
    rawCategory === 'tours' ||
    rawCategory === 'services'
      ? rawCategory
      : 'restaurant';

  return {
    id: docSnap.id,
    name: String(data.name ?? ''),
    category,
    description: String(data.description ?? ''),
    address: String(data.address ?? ''),
    whatsapp: String(data.whatsapp ?? ''),
    schedule: String(data.schedule ?? ''),
    latitude: typeof data.latitude === 'number' ? data.latitude : -6.153,
    longitude: typeof data.longitude === 'number' ? data.longitude : -79.714,
    imageDataUrl: String(data.imageDataUrl ?? ''),
    planTier: data.planTier === 'featured' ? 'featured' : 'standard',
    status: data.status === 'paused' ? 'paused' : 'active',
    membershipExpiresAtMs:
      typeof data.membershipExpiresAtMs === 'number' ? data.membershipExpiresAtMs : 0,
  };
}

export const BusinessesScreen: React.FC<BusinessesScreenProps> = ({ lang }) => {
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
        const validCached = cached.filter((item) => item.membershipExpiresAtMs > now);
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
            if (a.planTier !== b.planTier) {
              return a.planTier === 'featured' ? -1 : 1;
            }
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

  const mailtoSubject = encodeURIComponent('Membresía Negocio Aliado Motupe360');
  const mailtoHref = `mailto:jjunior.mattos23@gmail.com?subject=${mailtoSubject}`;

  return (
    <div className="min-h-screen bg-[#faf9f8] px-4 pt-3 pb-24">
      <div className="mx-auto max-w-4xl">
        <header className="mb-4">
          <h1 className="text-2xl font-extrabold text-[#231a0f]">{t.businessesTitle}</h1>
          <p className="mt-1 text-sm text-[#666666]">{t.businessesSubtitle}</p>
        </header>

        {/* Category Tabs */}
        <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
          {(
            ['all', 'restaurant', 'lodging', 'crafts', 'tours', 'services'] as const
          ).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[40px] shrink-0 rounded-lg px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[#ef8606] text-white'
                  : 'border border-[#e6e2dc] bg-white text-[#555555] hover:bg-neutral-50'
              }`}
            >
              {cat === 'all' ? t.businessesCatAll : categoryLabels[cat]}
            </button>
          ))}
        </div>

        {/* Listings */}
        {loading ? (
          <div className="rounded-2xl bg-white p-8 text-center text-sm text-[#777777] shadow-xs">
            {t.loading360}
          </div>
        ) : filteredBusinesses.length === 0 ? (
          <div className="mb-6 rounded-2xl bg-white p-8 text-center shadow-xs">
            <Store size={32} className="mx-auto mb-2 text-[#ef8606]" />
            <p className="text-sm text-[#666666]">{t.businessesEmpty}</p>
          </div>
        ) : (
          <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredBusinesses.map((biz) => {
              const cleanWa = biz.whatsapp.replace(/[^0-9]/g, '');
              const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${biz.latitude},${biz.longitude}`;

              return (
                <article
                  key={biz.id}
                  className="overflow-hidden rounded-2xl bg-white shadow-[0_4px_12px_rgba(0,0,0,0.07)]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setViewerItem({
                        title: biz.name,
                        subtitle: categoryLabels[biz.category],
                        description: biz.description,
                        imageUrl: biz.imageDataUrl,
                        whatsapp: biz.whatsapp,
                        address: biz.address,
                        schedule: biz.schedule,
                        latitude: biz.latitude,
                        longitude: biz.longitude,
                      })
                    }
                    className="group relative block w-full text-left cursor-pointer"
                  >
                    <img
                      src={biz.imageDataUrl}
                      alt={biz.name}
                      className="h-52 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3.5 py-2.5 text-white">
                      <span className="flex items-center gap-1.5 text-xs font-bold">
                        <Compass size={14} className="text-[#ef8606]" />
                        {t.view360}
                      </span>
                      {biz.planTier === 'featured' && (
                        <span className="flex items-center gap-1 text-[11px] font-bold text-[#f8ba5c]">
                          <Sparkles size={12} />
                          {t.businessesFeaturedBadge}
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#ef8606]">
                        {categoryLabels[biz.category]}
                      </span>
                      {biz.schedule && (
                        <span className="flex items-center gap-1 truncate text-[#777777]">
                          <Clock size={12} className="shrink-0" />
                          {biz.schedule}
                        </span>
                      )}
                    </div>

                    <h2 className="mt-1 text-base font-bold text-[#231a0f]">{biz.name}</h2>
                    <p className="mt-1 flex items-center gap-1 text-xs text-[#666666]">
                      <MapPin size={13} className="shrink-0 text-[#ef8606]" />
                      <span className="truncate">{biz.address}</span>
                    </p>
                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#555555]">
                      {biz.description}
                    </p>

                    <div className="mt-4 flex gap-2 border-t border-[#f2efe9] pt-3">
                      {cleanWa && (
                        <a
                          href={`https://wa.me/${cleanWa}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <MessageCircle size={15} />
                          <span>WhatsApp</span>
                        </a>
                      )}
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full border border-[#e2ddd5] bg-[#faf9f8] px-3 text-xs font-bold text-[#231a0f] hover:bg-neutral-100"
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

        {/* Membership CTA Banner for Local Businesses */}
        <section className="rounded-2xl bg-[#231a0f] p-5 text-white shadow-sm">
          <h2 className="text-base font-bold text-white">
            {t.businessesAdvertiseTitle}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-white/80">
            {t.businessesAdvertiseDesc}
          </p>
          <a
            href={mailtoHref}
            className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#ef8606] px-5 text-xs font-bold text-white transition-colors hover:bg-[#d97704]"
          >
            <Store size={16} />
            <span>{t.businessesAdvertiseCTA}</span>
          </a>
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
