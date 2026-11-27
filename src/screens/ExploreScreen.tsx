import React from 'react';
import { Place, places } from '../data/places';

type ExploreScreenProps = {
  onSelectPlace: (place: Place) => void;
};

export const ExploreScreen: React.FC<ExploreScreenProps> = ({ onSelectPlace }) => {
  return (
    <div className="min-h-screen bg-[#faf9f8] px-4 pt-6 pb-24">
      <div className="mx-auto grid max-w-2xl grid-cols-1 gap-4">
        {places.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectPlace(item)}
            className="w-full overflow-hidden rounded-2xl bg-white text-left shadow-[0_4px_12px_rgba(0,0,0,0.08)] transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer"
          >
            <img
              src={item.thumbnail}
              alt={item.name}
              className="h-56 w-full object-cover sm:h-64"
              loading="lazy"
            />
            <div className="p-3.5">
              <h2 className="mb-1 text-[17px] font-semibold text-[#1d1d1d]">
                {item.name}
              </h2>
              <p className="line-clamp-2 text-sm text-[#666666]">
                {item.description}
              </p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
