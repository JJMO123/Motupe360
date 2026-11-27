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
          <div className="rounded-2xl border border-[#eae6df] bg-white p-10 text-center text-sm text-[#7c7267]">
            {t.loading360}
          </div>
        ) : filteredBusinesses.length === 0 ? (
          <div className="mb-6 rounded-2xl border border-[#eae6df] bg-white p-10 text-center">
            <Store size={32} className="mx-auto mb-2.5 text-[#ef8606]" />
            <p className="text-sm text-[#5c5349]">{t.businessesEmpty}</p>
          </div>
        ) : (
          <div className="mb-6 grid grid-cols-1 gap-5 md:grid-cols-2">
            {filteredBusinesses.map((biz) => {
              const cleanWa = biz.whatsapp.replace(/[^0-9]/g, '');
              const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${biz.latitude},${biz.longitude}`;

              return (
                <article
                  key={biz.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#eae6df] bg-white"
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
                    className="group relative block w-full overflow-hidden bg-[#1c1611] text-left cursor-pointer"
                  >
                    <img
                      src={biz.imageDataUrl}
                      alt={biz.name}
                      className="h-56 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 via-black/30 to-transparent px-4 py-2.5 text-white">
                      <span className="flex items-center gap-1.5 text-xs font-semibold">
                        <Compass size={14} className="text-[#ef8606]" />
                        {t.view360}
                      </span>
                      {biz.planTier === 'featured' && (
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-[#f8ba5c]">
                          <Sparkles size={12} />
                          {t.businessesFeaturedBadge}
                        </span>
                      )}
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
                    </div>

                    <div className="mt-4 flex gap-2 border-t border-[#f0ece6] pt-3.5">
                      {cleanWa && (
                        <a
                          href={`https://wa.me/${cleanWa}`}
                          target="_blank"
                          rel="noopener noreferrer"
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

        {/* Membership CTA Banner for Local Businesses */}
        <section className="flex flex-col justify-between gap-4 rounded-2xl bg-[#1c1611] p-6 text-white sm:flex-row sm:items-center">
          <div className="max-w-xl">
            <h2 className="font-display text-lg font-semibold text-white">
              {t.businessesAdvertiseTitle}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-white/80 sm:text-sm">
              {t.businessesAdvertiseDesc}
            </p>
          </div>
          <a
            href={mailtoHref}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#ef8606] px-5 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#d97704]"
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
