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
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#161517]/65 p-3 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-creator-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[#E2DFE7] bg-white p-5 text-[#161517] shadow-2xl dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#E5BD0F] bg-[#FFF7DF] text-[#9E7B00] dark:border-[#f3cf1f]/40 dark:bg-[#28262C] dark:text-[#f3cf1f]">
              <Coffee size={24} />
            </div>
            <div>
              <p className="text-[11px] font-bold tracking-wider text-[#D92D4C] dark:text-[#f3cf1f] uppercase">
                Perú en 360°
              </p>
              <h2
                id="support-creator-title"
                className="font-display text-lg font-bold text-[#161517] dark:text-[#F7F6F2]"
              >
                {t.coffeeTitle}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeLabel}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EFECE6] text-[#4A4752] transition-colors hover:bg-[#E2DFE7] hover:text-[#161517] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:bg-[#34313A] dark:hover:text-[#F7F6F2] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
          {t.coffeeSubtitle}
        </p>

        <div className="mt-4 rounded-2xl border border-[#F42B6E]/30 bg-[#FFF5F2] p-4 dark:border-[#F42B6E]/35 dark:bg-[#28262C]">
          <div className="flex items-center gap-2 text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
            <Heart size={14} className="text-[#F42B6E]" fill="#F42B6E" />
            <span>{t.coffeeAmountsHint}</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
            {t.coffeeSupportNote}
          </p>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <a
            href={`mailto:${ADMIN_EMAIL}?subject=${mailtoSubject}&body=${mailtoBody}`}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-sm font-bold text-white transition-all hover:brightness-110"
          >
            <Mail size={16} />
            <span>{t.coffeeActionEmail}</span>
          </a>

          <button
            type="button"
            onClick={() => void handleCopyEmail()}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-4 text-xs font-semibold text-[#161517] transition-colors hover:border-[#FF5412]/50 hover:bg-[#E5E0D6] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#34313A] cursor-pointer"
          >
            {copiedEmail ? (
              <>
                <Check size={15} className="text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-700 dark:text-emerald-300">{t.coffeeCopied}</span>
              </>
            ) : (
              <>
                <Copy size={15} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                <span>{t.coffeeCopyEmail}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
