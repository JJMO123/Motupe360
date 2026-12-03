import { Check, Coffee, Copy, Heart, Mail, X } from 'lucide-react';
import React, { useState } from 'react';
import { ADMIN_EMAIL } from '../firebase';
import { Language, uiText } from '../i18n/translations';

type SupportCreatorModalProps = {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
};

export const SupportCreatorModal: React.FC<SupportCreatorModalProps> = ({
  isOpen,
  onClose,
  lang,
}) => {
  const t = uiText[lang];
  const [copiedEmail, setCopiedEmail] = useState(false);

  if (!isOpen) return null;

  const mailtoSubject = encodeURIComponent(
    lang === 'en'
      ? 'Coffee for Peru in 360° Creator - Support'
      : 'Café para el creador de Perú en 360° - Apoyo'
  );
  const mailtoBody = encodeURIComponent(
    lang === 'en'
      ? 'Hi Junior, I want to buy you a coffee to support Peru in 360°! Please share your Yape, Plin, or support link.'
      : 'Hola Junior, quiero invitarte un café para apoyar Perú en 360°. Por favor compárteme tu Yape, Plin o enlace de apoyo.'
  );

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(ADMIN_EMAIL);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2400);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1C1917]/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-creator-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[#E7E5E4] bg-white p-5 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#FDBA74] bg-[#FFF7ED] text-[#EA580C]">
              <Coffee size={24} />
            </div>
            <div>
              <p className="text-[11px] font-bold tracking-wider text-[#EA580C] uppercase">
                Perú en 360°
              </p>
              <h2
                id="support-creator-title"
                className="font-display text-lg font-bold text-[#1C1917]"
              >
                {t.coffeeTitle}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeLabel}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FAF9F6] text-[#57534E] transition-colors hover:bg-[#FFF7ED] hover:text-[#1C1917] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[#57534E]">
          {t.coffeeSubtitle}
        </p>

        <div className="mt-4 rounded-2xl border border-[#FDBA74]/70 bg-[#FFF7ED]/70 p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1C1917]">
            <Heart size={14} className="text-[#EA580C]" fill="#EA580C" />
            <span>{t.coffeeAmountsHint}</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">
            {t.coffeeSupportNote}
          </p>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <a
            href={`mailto:${ADMIN_EMAIL}?subject=${mailtoSubject}&body=${mailtoBody}`}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-4 text-sm font-bold text-white transition-colors hover:bg-[#C2410C]"
          >
            <Mail size={16} />
            <span>{t.coffeeActionEmail}</span>
          </a>

          <button
            type="button"
            onClick={() => void handleCopyEmail()}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-4 text-xs font-semibold text-[#1C1917] transition-colors hover:border-[#FDBA74] hover:bg-[#FFF7ED] cursor-pointer"
          >
            {copiedEmail ? (
              <>
                <Check size={15} className="text-emerald-600" />
                <span className="text-emerald-700">{t.coffeeCopied}</span>
              </>
            ) : (
              <>
                <Copy size={15} className="text-[#F97316]" />
                <span>{t.coffeeCopyEmail}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
