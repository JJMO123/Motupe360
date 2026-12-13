import {
  Award,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Image as ImageIcon,
  MapPin,
  Maximize2,
  MessageCircle,
  Minimize2,
  Navigation,
  QrCode,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getCityById, useAllCities } from '../data/cities';
import { uiText } from '../i18n/translations';
import type {
  BusinessCategory,
  BusinessPhotoRecord,
  BusinessRecord,
  GeoCoords,
  Language,
} from '../types/app';
import { trackVisit } from '../utils/analytics';
import { getBusinessShareUrl, subscribeBusinessPhotos } from '../utils/businesses';
import { formatDistanceCompact, haversineKm } from '../utils/customPlaces';
import { PanoramaViewer } from './PanoramaViewer';
import { QRCodeModal } from './QRCodeModal';
import { ResilientImage } from './ResilientImage';

type BusinessDetailModalProps = {
  business: BusinessRecord | null;
  onClose: () => void;
  lang: Language;
  userLocation?: GeoCoords | null;
};

type BusinessAngle = {
  id: string;
  imageUrl: string;
  label: string;
  is360: boolean;
};

export const BusinessDetailModal: React.FC<BusinessDetailModalProps> = ({
  business,
  onClose,
  lang,
  userLocation,
}) => {
  const { user } = useAuth();
  const t = uiText[lang];
  const allCities = useAllCities();
  const [extraPhotos, setExtraPhotos] = useState<BusinessPhotoRecord[]>([]);
  const [activeAngleIdx, setActiveAngleIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showQRModal, setShowQRModal] = useState(false);
  const [viewerControlsVisible, setViewerControlsVisible] = useState(true);
  const pushedHistoryRef = useRef(false);
  const isFullscreenRef = useRef(false);
  const showQRModalRef = useRef(false);
  const onCloseRef = useRef(onClose);
  isFullscreenRef.current = isFullscreen;
  showQRModalRef.current = showQRModal;
  onCloseRef.current = onClose;

  useEffect(() => {
    setActiveAngleIdx(0);
    setIsFullscreen(false);
    setShowQRModal(false);
    setViewerControlsVisible(true);
    if (!business) {
      setExtraPhotos([]);
      return;
    }

    const unsub = subscribeBusinessPhotos(
      business.id,
      (items) => {
        setExtraPhotos(items);
      },
      () => {
        setExtraPhotos([]);
      }
    );

    return () => {
      unsub();
    };
  }, [business]);

  const angles = useMemo<BusinessAngle[]>(() => {
    if (!business) return [];
    const base: BusinessAngle[] = [
      {
        id: 'cover',
        imageUrl: business.imageDataUrl,
        label: t.businessMainViewLabel,
        is360: business.is360 !== false,
      },
    ];
    for (const extra of extraPhotos) {
      base.push({
        id: extra.id,
        imageUrl: extra.imageDataUrl,
        label: extra.label || 'Vista 360°',
        is360: extra.is360,
      });
    }
    return base;
  }, [business, extraPhotos, t.businessMainViewLabel]);

  useEffect(() => {
    if (activeAngleIdx >= angles.length && angles.length > 0) {
      setActiveAngleIdx(0);
    }
    setViewerControlsVisible(true);
  }, [activeAngleIdx, angles.length]);

  useEffect(() => {
    if (!business) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showQRModal) {
          setShowQRModal(false);
        } else if (isFullscreen) {
          setIsFullscreen(false);
        } else {
          onClose();
        }
      } else if (e.key === 'ArrowRight' && angles.length > 1) {
        setActiveAngleIdx((prev) => (prev + 1) % angles.length);
      } else if (e.key === 'ArrowLeft' && angles.length > 1) {
        setActiveAngleIdx((prev) => (prev - 1 + angles.length) % angles.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [business, isFullscreen, showQRModal, angles.length, onClose]);

  useEffect(() => {
    if (!business) return;
    if (typeof window === 'undefined' || !window.history?.pushState) return;

    window.history.pushState({ peru360BizModal: business.id }, '');
    pushedHistoryRef.current = true;

    const handlePopState = () => {
      if (!pushedHistoryRef.current) return;
      if (showQRModalRef.current) {
        setShowQRModal(false);
        window.history.pushState({ peru360BizModal: business.id }, '');
        return;
      }
      if (isFullscreenRef.current) {
        setIsFullscreen(false);
        window.history.pushState({ peru360BizModal: business.id }, '');
        return;
      }
      pushedHistoryRef.current = false;
      onCloseRef.current();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        const state = window.history.state as { peru360BizModal?: string } | null;
        if (state?.peru360BizModal === business.id) {
          window.history.back();
        }
      }
    };
  }, [business]);

  if (!business) return null;

  const activeAngle = angles[activeAngleIdx] ?? angles[0];
  const categoryLabels: Record<BusinessCategory, string> = {
    restaurant: t.businessesCatRestaurant,
    lodging: t.businessesCatLodging,
    crafts: t.businessesCatCrafts,
    tours: t.businessesCatTours,
    services: t.businessesCatServices,
  };
  const city =
    allCities.find((c) => c.id === (business.cityId || 'motupe')) ??
    getCityById(business.cityId || 'motupe');
  const cleanWhatsapp = business.whatsapp.replace(/[^0-9]/g, '');
  const hasCoords =
    typeof business.latitude === 'number' &&
    typeof business.longitude === 'number' &&
    !Number.isNaN(business.latitude) &&
    !Number.isNaN(business.longitude);
  const distanceKm =
    userLocation && hasCoords
      ? haversineKm(userLocation, {
          latitude: business.latitude,
          longitude: business.longitude,
        })
      : null;

  const shareUrl = getBusinessShareUrl(business.id);

  const handleWhatsappTap = () => {
    void trackVisit({
      screen: 'businesses',
      placeId: `biz_wa_${business.id}`,
      lang,
      user,
    });
  };

  const handleDirectionsTap = () => {
    void trackVisit({
      screen: 'businesses',
      placeId: `biz_dir_${business.id}`,
      lang,
      user,
    });
  };

  const handleShareTap = () => {
    void trackVisit({
      screen: 'businesses',
      placeId: `biz_share_${business.id}`,
      lang,
      user,
    });
    setShowQRModal(true);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#161517]/85 p-0 backdrop-blur-xs sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label={business.name}
      >
        <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-white dark:bg-[#1F1E22] sm:h-[92dvh] sm:max-w-3xl sm:rounded-2xl sm:border sm:border-[#E2DFE7] dark:sm:border-[#34313A]">
          {/* Interactive 360° / Standard Photo Viewer Canvas */}
          <div
            onClick={
              !activeAngle.is360
                ? () => setViewerControlsVisible((prev) => !prev)
                : undefined
            }
            className={
              isFullscreen
                ? 'fixed inset-0 z-50 h-[100dvh] bg-[#161517] touch-none overscroll-contain'
                : 'relative h-[46dvh] min-h-[250px] w-full shrink-0 bg-[#161517] touch-none overscroll-contain sm:h-[48dvh]'
            }
          >
            {activeAngle.is360 ? (
              <PanoramaViewer
                key={`${business.id}-${activeAngle.id}-${activeAngle.imageUrl}`}
                imageUrl={activeAngle.imageUrl}
                alt={`${business.name} - ${activeAngle.label}`}
                isFullscreen={isFullscreen}
                onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
                lang={lang}
                controlsVisible={viewerControlsVisible}
                onControlsVisibleChange={setViewerControlsVisible}
              />
            ) : (
              <ResilientImage
                src={activeAngle.imageUrl}
                alt={`${business.name} - ${activeAngle.label}`}
                loading="eager"
                retryLabel={t.retryLabel}
                errorLabel={t.imageLoadError}
                wrapperClassName="relative h-full w-full bg-[#161517]"
                className="h-full w-full bg-[#161517] object-contain"
              />
            )}

            {/* Top Floating Header Overlay */}
            <div
              onClick={(e) => e.stopPropagation()}
              className={`pointer-events-none absolute top-[max(0.875rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] left-[max(1rem,env(safe-area-inset-left))] z-20 flex items-center justify-between gap-2 transition-all duration-200 ${
                viewerControlsVisible ? 'opacity-100 visible' : 'opacity-0 invisible'
              }`}
            >
              <div
                className={`${viewerControlsVisible ? 'pointer-events-auto' : 'pointer-events-none'} max-w-[70%] rounded-2xl border border-[#34313A] bg-[#161517]/80 px-3.5 py-2 text-[#F7F6F2] shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md`}
              >
                <div className="font-display truncate text-xs font-bold sm:text-sm">
                  {business.name}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-[#f3cf1f]">
                  <span>{activeAngle.label}</span>
                  {angles.length > 1 && (
                    <span className="text-white/75 tabular-nums">
                      ({activeAngleIdx + 1}/{angles.length})
                    </span>
                  )}
                </div>
              </div>

              <div className={`${viewerControlsVisible ? 'pointer-events-auto' : 'pointer-events-none'} flex items-center gap-2`}>
                {!activeAngle.is360 && (
                  <button
                    type="button"
                    onClick={() => setIsFullscreen((prev) => !prev)}
                    aria-label={isFullscreen ? t.exitFullscreen : t.fullscreenLabel}
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-[#34313A] bg-[#161517]/80 text-[#F7F6F2] backdrop-blur-md transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#28262C] cursor-pointer"
                  >
                    {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsFullscreen(false);
                    onClose();
                  }}
                  aria-label={t.closeLabel}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-[#34313A] bg-[#161517]/80 text-[#F7F6F2] backdrop-blur-md transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#28262C] cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Prev / Next Angle Overlay Buttons when multiple photos exist */}
            {angles.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveAngleIdx((prev) => (prev - 1 + angles.length) % angles.length);
                  }}
                  aria-label={t.previous}
                  className={`absolute top-1/2 left-3 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#161517]/75 text-white shadow-lg backdrop-blur-md transition-all duration-200 hover:border-[#f3cf1f] hover:text-[#f3cf1f] cursor-pointer ${
                    viewerControlsVisible
                      ? 'opacity-100 visible pointer-events-auto'
                      : 'opacity-0 invisible pointer-events-none'
                  }`}
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveAngleIdx((prev) => (prev + 1) % angles.length);
                  }}
                  aria-label={t.next}
                  className={`absolute top-1/2 right-3 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#161517]/75 text-white shadow-lg backdrop-blur-md transition-all duration-200 hover:border-[#f3cf1f] hover:text-[#f3cf1f] cursor-pointer ${
                    viewerControlsVisible
                      ? 'opacity-100 visible pointer-events-auto'
                      : 'opacity-0 invisible pointer-events-none'
                  }`}
                >
                  <ChevronRight size={18} />
                </button>
              </>
            )}
          </div>

          {/* Scrollable Details + Multi-Angle Gallery Strip */}
          {!isFullscreen && (
            <div className="flex-1 overflow-y-auto bg-white p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-[#161517] dark:bg-[#1F1E22] dark:text-[#F7F6F2] sm:p-5">
              {/* Multi-angle Thumbnail Switcher */}
              {angles.length > 1 && (
                <div className="mb-4 border-b border-[#ECE8F0] pb-4 dark:border-[#2A2830]">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                      <Compass size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                      <span>{t.businessAnglesLabel}</span>
                    </span>
                    <span className="text-[11px] font-semibold tabular-nums text-[#6F6A7A] dark:text-[#948F9E]">
                      {angles.length} {angles.length === 1 ? 'vista' : 'vistas'}
                    </span>
                  </div>
                  <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
                    {angles.map((angle, idx) => {
                      const selected = idx === activeAngleIdx;
                      return (
                        <button
                          key={angle.id}
                          type="button"
                          onClick={() => setActiveAngleIdx(idx)}
                          className={`group relative flex w-28 shrink-0 flex-col overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                            selected
                              ? 'border-[#FF5412] ring-2 ring-[#FF5412]/35 dark:border-[#f3cf1f] dark:ring-[#f3cf1f]/35'
                              : 'border-[#E2DFE7] hover:border-[#FF5412]/60 dark:border-[#34313A] dark:hover:border-[#f3cf1f]/60'
                          }`}
                        >
                          <div className="relative h-16 w-full bg-[#161517]">
                            <ResilientImage
                              src={angle.imageUrl}
                              alt={angle.label}
                              className="h-full w-full object-cover"
                              retryLabel={t.retryLabel}
                              errorLabel={t.imageLoadError}
                              compact
                              insideInteractive
                            />
                            <span
                              className={`pointer-events-none absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                                angle.is360
                                  ? 'bg-[#161517]/85 text-[#f3cf1f]'
                                  : 'bg-[#161517]/75 text-white'
                              }`}
                            >
                              {angle.is360 ? <Compass size={9} /> : <ImageIcon size={9} />}
                              <span>{angle.is360 ? '360°' : 'Foto'}</span>
                            </span>
                          </div>
                          <span
                            className={`truncate px-2 py-1 text-[11px] font-semibold ${
                              selected
                                ? 'bg-[#FFF5F2] text-[#D92D4C] dark:bg-[#2A2426] dark:text-[#f3cf1f]'
                                : 'bg-[#F7F6F2] text-[#4A4752] dark:bg-[#28262C] dark:text-[#C6C2CE]'
                            }`}
                          >
                            {angle.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Category + Tier Badges + City + Distance */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg border border-[#E2DFE7] bg-[#EFECE6] px-2.5 py-1 text-[11px] font-bold tracking-wide text-[#D92D4C] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#f3cf1f]">
                    {categoryLabels[business.category]}
                  </span>
                  {business.planTier === 'tourist' ? (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-[#E5BD0F] bg-[#FFF7DF] px-2.5 py-1 text-[11px] font-bold text-[#9E7B00] dark:border-[#f3cf1f]/40 dark:bg-[#f3cf1f]/10 dark:text-[#f3cf1f]">
                      <Award size={12} />
                      {t.businessesTouristBadge}
                    </span>
                  ) : business.planTier === 'featured' ? (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-[#FF5412]/40 bg-[#FFF5F2] px-2.5 py-1 text-[11px] font-bold text-[#D92D4C] dark:bg-[#FF5412]/15 dark:text-[#FF7A4D]">
                      <Sparkles size={12} />
                      {t.businessesFeaturedBadge}
                    </span>
                  ) : (
                    <span className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-2.5 py-1 text-[11px] font-semibold text-[#4A4752] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE]">
                      {t.businessesStandardBadge}
                    </span>
                  )}
                  <span className="rounded-lg border border-[#E2DFE7] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4A4752] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#C6C2CE]">
                    {city.shortName}
                  </span>
                </div>

                {distanceKm !== null && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold tabular-nums text-[#9E7B00] dark:text-[#f3cf1f]">
                    <MapPin size={13} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                    {formatDistanceCompact(distanceKm, lang)}
                  </span>
                )}
              </div>

              <h2 className="font-display mt-2.5 text-xl font-bold text-[#161517] dark:text-[#F7F6F2] sm:text-2xl">
                {business.name}
              </h2>

              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                {business.description}
              </p>

              {/* Schedule & Address */}
              {(business.address || business.schedule) && (
                <div className="mt-4 grid grid-cols-1 gap-2.5 rounded-2xl border border-[#E2DFE7] bg-[#F7F6F2] p-3.5 dark:border-[#34313A] dark:bg-[#161517] sm:grid-cols-2">
                  {business.address && (
                    <div className="flex items-start gap-2.5">
                      <MapPin
                        size={15}
                        className="mt-0.5 shrink-0 text-[#FF5412] dark:text-[#f3cf1f]"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[#6F6A7A] dark:text-[#948F9E]">
                          {t.businessAddressLabel}
                        </p>
                        <p className="text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
                          {business.address}
                        </p>
                      </div>
                    </div>
                  )}
                  {business.schedule && (
                    <div className="flex items-start gap-2.5">
                      <Clock
                        size={15}
                        className="mt-0.5 shrink-0 text-[#FF5412] dark:text-[#f3cf1f]"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[#6F6A7A] dark:text-[#948F9E]">
                          {t.businessScheduleLabel}
                        </p>
                        <p className="text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
                          {business.schedule}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Promo & Passport Perks */}
              {(business.promoText || business.passportBenefit) && (
                <div className="mt-3.5 space-y-2">
                  {business.promoText && (
                    <div className="flex items-start gap-2 rounded-xl border border-[#E5BD0F] bg-[#FFF7DF] px-3.5 py-2.5 text-xs font-semibold text-[#785C00] dark:border-[#f3cf1f]/35 dark:bg-[#f3cf1f]/10 dark:text-[#f3cf1f]">
                      <Tag
                        size={14}
                        className="mt-0.5 shrink-0 text-[#9E7B00] dark:text-[#f3cf1f]"
                      />
                      <span>{business.promoText}</span>
                    </div>
                  )}
                  {business.passportBenefit && (
                    <div className="flex items-start gap-2 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-3.5 py-2.5 text-xs font-semibold text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]">
                      <Award size={14} className="mt-0.5 shrink-0 text-[#FF5412]" />
                      <span>{business.passportBenefit}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Primary Action Buttons */}
              <div className="mt-5 flex flex-wrap gap-2.5 border-t border-[#ECE8F0] pt-4 dark:border-[#2A2830]">
                {cleanWhatsapp && (
                  <a
                    href={`https://wa.me/${cleanWhatsapp}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleWhatsappTap}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-xs font-bold text-white shadow-[0_6px_18px_rgba(244,43,110,0.25)] transition-all hover:brightness-110"
                  >
                    <MessageCircle size={16} />
                    <span>WhatsApp</span>
                  </a>
                )}

                {hasCoords && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${business.latitude},${business.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleDirectionsTap}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-4 text-xs font-bold text-[#161517] transition-colors hover:border-[#FF5412]/50 hover:bg-[#E5E0D6] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#34313A]"
                  >
                    <Navigation size={15} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                    <span>{t.directions}</span>
                  </a>
                )}

                {shareUrl && (
                  <button
                    type="button"
                    onClick={handleShareTap}
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-white px-4 text-xs font-bold text-[#161517] transition-colors hover:border-[#FF5412]/50 hover:bg-[#EFECE6] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                  >
                    <QrCode size={15} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                    <span>{t.businessShareBtn}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <QRCodeModal
        isOpen={showQRModal}
        onClose={() => setShowQRModal(false)}
        url={shareUrl}
        label={business.name}
        subtitle={`${categoryLabels[business.category]} · ${city.name}`}
        lang={lang}
      />
    </>
  );
};
