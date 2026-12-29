import { useState } from 'react';

export const SMART_OWL_AVATAR_WEBP = '/assets/brand/smart-owl-avatar.webp';
export const SMART_OWL_AVATAR_PNG = '/assets/brand/smart-owl-avatar.png';
export const SMART_OWL_HERO_WEBP = '/assets/brand/smart-owl-hero.webp';
export const SMART_OWL_HERO_PNG = '/assets/brand/smart-owl-hero.png';
export const APP_ICON_SRC = '/icon.svg';

export function OwlMark({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Ear tufts + scholarly dome */}
      <path
        d="M9 11L13.2 7.2L15.4 10.2C16.2 10 17.1 9.9 18 9.9C18.9 9.9 19.8 10 20.6 10.2L22.8 7.2L27 11C28.8 13.1 29.8 15.9 29.8 19C29.8 25.6 24.5 30.2 18 30.2C11.5 30.2 6.2 25.6 6.2 19C6.2 15.9 7.2 13.1 9 11Z"
        fill="currentColor"
      />
      {/* Warm ivory facial disc */}
      <path
        d="M11.6 15.2C12.9 13.6 15.4 13.5 17 15L18 16L19 15C20.6 13.5 23.1 13.6 24.4 15.2C25.5 16.5 25.5 18.8 24.2 20.3C22.7 22.1 20.1 22.4 18 21.5C15.9 22.4 13.3 22.1 11.8 20.3C10.5 18.8 10.5 16.5 11.6 15.2Z"
        fill="#F8F5EF"
      />
      {/* Owl eyes */}
      <circle cx="14.6" cy="17.6" r="1.7" fill="#232624" />
      <circle cx="21.4" cy="17.6" r="1.7" fill="#232624" />
      <circle cx="15.1" cy="17.1" r="0.55" fill="#FFFEFA" />
      <circle cx="21.9" cy="17.1" r="0.55" fill="#FFFEFA" />
      {/* Ochre beak */}
      <path d="M18 18.7L16.3 20.6L18 22.1L19.7 20.6L18 18.7Z" fill="#C88F3B" />
      {/* Minimal book belly feather */}
      <path
        d="M12.5 25.8C14.1 24.8 16.1 24.6 18 25.3C19.9 24.6 21.9 24.8 23.5 25.8"
        stroke="#F8F5EF"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.8"
      />
    </svg>
  );
}

export function AppBrandIcon({
  className = 'w-9 h-9',
  alt = 'StudyDesk app icon',
}: {
  className?: string;
  alt?: string;
}) {
  const [errored, setErrored] = useState(false);

  if (errored) {
    return (
      <span
        className={`${className} rounded-xl bg-[#2E5A44] text-white inline-flex items-center justify-center shrink-0`}
        aria-label={alt}
      >
        <OwlMark className="w-3/5 h-3/5" />
      </span>
    );
  }

  return (
    <img
      src={APP_ICON_SRC}
      alt={alt}
      decoding="async"
      onError={() => setErrored(true)}
      className={`${className} rounded-xl object-cover shrink-0 select-none`}
    />
  );
}

export function SmartOwlAvatar({
  className = 'w-6 h-6',
  alt = 'Smart Owl AI assistant',
  thinking = false,
  eager = false,
}: {
  className?: string;
  alt?: string;
  thinking?: boolean;
  eager?: boolean;
}) {
  const [errored, setErrored] = useState(false);

  if (errored) {
    return (
      <span
        className={`${className} rounded-full bg-[#E5EFE8] dark:bg-[#2A3B31] text-[#2E5A44] dark:text-[#7EB396] inline-flex items-center justify-center shrink-0 ${
          thinking ? 'animate-pulse' : ''
        }`}
        aria-label={alt}
      >
        <OwlMark className="w-3/5 h-3/5" />
      </span>
    );
  }

  return (
    <span
      className={`${className} rounded-full overflow-hidden bg-[#FAF7F0] ring-1 ring-[#D9D1C3] dark:ring-[#4A524C] inline-flex items-center justify-center shrink-0 select-none ${
        thinking ? 'ring-2 ring-[#2E5A44] dark:ring-[#7EB396] animate-pulse' : ''
      }`}
    >
      <picture className="w-full h-full block">
        <source srcSet={SMART_OWL_AVATAR_WEBP} type="image/webp" />
        <img
          src={SMART_OWL_AVATAR_PNG}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setErrored(true)}
          className="w-full h-full object-cover object-center"
        />
      </picture>
    </span>
  );
}

export function SmartOwlHero({
  className = 'w-32 h-32',
  alt = 'Smart Owl mascot saying Ready ho Veer?',
  eager = false,
}: {
  className?: string;
  alt?: string;
  eager?: boolean;
}) {
  const [errored, setErrored] = useState(false);

  if (errored) {
    return <OwlDeskIllustration className={className} />;
  }

  return (
    <div
      className={`${className} rounded-2xl overflow-hidden bg-[#FCFBF6] border border-[#E4DED4] dark:border-[#3A413B] shadow-xs shrink-0 select-none`}
    >
      <picture className="w-full h-full block">
        <source srcSet={SMART_OWL_HERO_WEBP} type="image/webp" />
        <img
          src={SMART_OWL_HERO_PNG}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setErrored(true)}
          className="w-full h-full object-contain"
        />
      </picture>
    </div>
  );
}

export function OwlDeskIllustration({ className = 'w-28 h-24' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 132 104"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Subtle botanical sprigs */}
      <path d="M22 86C16 74 14 58 20 44" stroke="#5A836B" strokeWidth="1.6" strokeLinecap="round" />
      <ellipse cx="14" cy="68" rx="4.5" ry="2.2" transform="rotate(-32 14 68)" fill="#BBD0C0" />
      <ellipse cx="22" cy="58" rx="4.8" ry="2.3" transform="rotate(28 22 58)" fill="#8BAE95" />
      <ellipse cx="18" cy="48" rx="4.2" ry="2.1" transform="rotate(-20 18 48)" fill="#5A836B" />

      <path d="M108 86C114 75 117 61 112 49" stroke="#5A836B" strokeWidth="1.6" strokeLinecap="round" />
      <ellipse cx="115" cy="71" rx="4.5" ry="2.2" transform="rotate(28 115 71)" fill="#BBD0C0" />
      <ellipse cx="107" cy="61" rx="4.6" ry="2.2" transform="rotate(-30 107 61)" fill="#8BAE95" />
      <ellipse cx="112" cy="51" rx="4.2" ry="2.1" transform="rotate(18 112 51)" fill="#5A836B" />

      {/* Ground shadow */}
      <ellipse cx="66" cy="90" rx="46" ry="5.5" fill="#DDD5C7" />

      {/* Book stack */}
      <rect x="28" y="75" width="76" height="12" rx="3" fill="#2E5A44" />
      <rect x="31" y="78" width="66" height="6" rx="1.5" fill="#F8F5EF" />
      <rect x="36" y="64" width="60" height="11" rx="2.5" fill="#C88F3B" />
      <rect x="39" y="66.5" width="51" height="6" rx="1.2" fill="#FFFDF8" />
      <rect x="32" y="54" width="68" height="10" rx="2.5" fill="#46725B" />
      <rect x="35" y="56.5" width="59" height="5" rx="1.2" fill="#F4EFE6" />

      {/* Smart Owl perched calmly */}
      <path
        d="M50 20L56.5 13L60.2 17.8C62.1 17.2 64 16.9 66 16.9C68 16.9 69.9 17.2 71.8 17.8L75.5 13L82 20C85.2 23.7 86.5 29.2 86.5 35.8C86.5 47.4 77.6 54.4 66 54.4C54.4 54.4 45.5 47.4 45.5 35.8C45.5 29.2 46.8 23.7 50 20Z"
        fill="#2E5A44"
      />
      {/* Ivory chest */}
      <ellipse cx="66" cy="44" rx="11.5" ry="9.5" fill="#EFE8DC" />
      <path d="M60 43.5C61.8 44.8 63.4 44.8 65 43.5" stroke="#B7AD9D" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M67 43.5C68.8 44.8 70.4 44.8 72 43.5" stroke="#B7AD9D" strokeWidth="1.2" strokeLinecap="round" />
      {/* Wing accents */}
      <path d="M46.5 35C49.5 39 51 45 50.5 49.5" stroke="#1F4432" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M85.5 35C82.5 39 81 45 81.5 49.5" stroke="#1F4432" strokeWidth="2.5" strokeLinecap="round" />
      {/* Facial disc */}
      <circle cx="59" cy="30" r="7.5" fill="#FFFEFA" />
      <circle cx="73" cy="30" r="7.5" fill="#FFFEFA" />
      {/* Minimal round scholarly spectacles */}
      <circle cx="59" cy="30" r="5.6" stroke="#C88F3B" strokeWidth="1.4" />
      <circle cx="73" cy="30" r="5.6" stroke="#C88F3B" strokeWidth="1.4" />
      <path d="M64.6 30H67.4" stroke="#C88F3B" strokeWidth="1.4" strokeLinecap="round" />
      {/* Eyes */}
      <circle cx="59" cy="30" r="2.3" fill="#232624" />
      <circle cx="73" cy="30" r="2.3" fill="#232624" />
      <circle cx="59.8" cy="29.1" r="0.75" fill="#FFFFFF" />
      <circle cx="73.8" cy="29.1" r="0.75" fill="#FFFFFF" />
      {/* Beak */}
      <path d="M66 32.5L63.5 35.8L66 38.2L68.5 35.8L66 32.5Z" fill="#C88F3B" />
      {/* Tiny feet gripping book */}
      <path d="M58 54.5H63M69 54.5H74" stroke="#C88F3B" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
