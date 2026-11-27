import { Images } from 'lucide-react';
import React from 'react';
import { PWAInstallButton } from '../components/PWAInstallButton';

type WelcomeScreenProps = {
  onEnterGallery: () => void;
};

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onEnterGallery }) => {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-white px-4 py-8">
      <div className="flex w-full max-w-md flex-col items-center">
        <img
          src="/assets/logo-grande.png"
          alt="Motupe360"
          className="mb-8 h-52 w-52 object-contain sm:h-64 sm:w-64"
        />

        <div className="mb-8 text-center">
          <h1 className="text-4xl font-extrabold tracking-tight text-[#231a0f]">
            ¡Bienvenido!
          </h1>
          <p className="mt-2 text-base text-[#555555]">
            Descubre la maravilla de Motupe en 360°
          </p>
        </div>

        <div className="flex w-full flex-col gap-3">
          <button
            type="button"
            onClick={onEnterGallery}
            className="flex w-full items-center justify-center gap-3 rounded-full bg-[#ef8606] py-4 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#d97704] active:scale-[0.99] cursor-pointer"
          >
            <Images size={24} />
            <span>Galería 360</span>
          </button>

          <PWAInstallButton variant="full" />
        </div>
      </div>
    </main>
  );
};
