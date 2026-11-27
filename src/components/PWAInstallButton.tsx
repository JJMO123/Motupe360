import { Download, Share, Smartphone, X } from 'lucide-react';
import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

type PWAInstallButtonProps = {
  variant?: 'full' | 'compact';
};

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'full'
            ? 'flex w-full items-center justify-center gap-2.5 rounded-full border-2 border-[#ef8606] bg-white py-3.5 text-base font-bold text-[#ef8606] transition-colors hover:bg-[#fff7ed] cursor-pointer'
            : 'flex items-center gap-1.5 rounded-full bg-[#ef8606] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#d97704] cursor-pointer'
        }
      >
        <Download size={variant === 'full' ? 20 : 15} />
        <span>Instalar App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuideModal(true)}
          className={
            variant === 'full'
              ? 'flex w-full items-center justify-center gap-2.5 rounded-full border-2 border-[#ef8606] bg-white py-3.5 text-base font-bold text-[#ef8606] transition-colors hover:bg-[#fff7ed] cursor-pointer'
              : 'flex items-center gap-1.5 rounded-full border border-[#ef8606] bg-white px-3 py-1.5 text-xs font-bold text-[#ef8606] transition-colors hover:bg-[#fff7ed] cursor-pointer'
          }
        >
          <Smartphone size={variant === 'full' ? 20 : 15} />
          <span>Instalar en iPhone</span>
        </button>

        {showGuideModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-[#231a0f]">
                  Instalar Motupe360 en iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  aria-label="Cerrar"
                  className="rounded-full p-1 text-[#666666] hover:bg-neutral-100 cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-[#444444]">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ef8606]/15 text-xs font-bold text-[#ef8606]">
                    1
                  </span>
                  <span>
                    Toca el botón <strong className="inline-flex items-center gap-1">Compartir <Share size={14} /></strong> en la barra inferior de Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ef8606]/15 text-xs font-bold text-[#ef8606]">
                    2
                  </span>
                  <span>
                    Desliza hacia abajo y elige <strong>Agregar a inicio</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="mt-5 w-full rounded-full bg-[#ef8606] py-2.5 text-sm font-bold text-white hover:bg-[#d97704] cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
