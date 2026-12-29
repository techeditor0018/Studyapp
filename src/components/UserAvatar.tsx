import { useEffect, useState } from 'react';

export const PERSONAL_AVATAR_STORAGE_KEY = 'studydesk.personalAvatarDataUrl';
const AVATAR_CHANGE_EVENT = 'studydesk:personal-avatar-changed';

export function getStoredPersonalAvatar(): string | null {
  try {
    const val = window.localStorage.getItem(PERSONAL_AVATAR_STORAGE_KEY);
    return val && val.startsWith('data:image/') ? val : null;
  } catch {
    return null;
  }
}

export function setStoredPersonalAvatar(dataUrl: string): void {
  try {
    window.localStorage.setItem(PERSONAL_AVATAR_STORAGE_KEY, dataUrl);
    window.dispatchEvent(new CustomEvent(AVATAR_CHANGE_EVENT));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearStoredPersonalAvatar(): void {
  try {
    window.localStorage.removeItem(PERSONAL_AVATAR_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(AVATAR_CHANGE_EVENT));
  } catch {
    // Ignore storage errors cleanly
  }
}

export function usePersonalAvatar(): string | null {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() =>
    typeof window === 'undefined' ? null : getStoredPersonalAvatar()
  );

  useEffect(() => {
    const sync = () => setAvatarUrl(getStoredPersonalAvatar());
    window.addEventListener(AVATAR_CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(AVATAR_CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return avatarUrl;
}

/**
 * Resizes an uploaded personal avatar photo to a crisp 256×256 centered square
 * JPEG so it stays sharp on mobile screens and lightweight in localStorage.
 */
export async function compressAvatarImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, or WebP).');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image.'));
      el.src = objectUrl;
    });

    const target = 256;
    const canvas = document.createElement('canvas');
    canvas.width = target;
    canvas.height = target;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable in this browser.');

    const srcSize = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = Math.max(0, Math.round(((img.naturalWidth || img.width) - srcSize) / 2));
    // Bias crop slightly upward so faces stay nicely centered in circular frames
    const sy = Math.max(0, Math.round(((img.naturalHeight || img.height) - srcSize) * 0.25));

    ctx.drawImage(img, sx, sy, srcSize, srcSize, 0, 0, target, target);
    return canvas.toDataURL('image/jpeg', 0.88);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function getInitials(name?: string | null): string {
  const cleaned = (name || 'S').trim();
  if (!cleaned) return 'S';
  return cleaned
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'S';
}

interface UserAvatarProps {
  name?: string | null;
  photoUrl?: string | null;
  className?: string;
  textClassName?: string;
  alt?: string;
}

export function UserAvatar({
  name,
  photoUrl,
  className = 'w-8 h-8',
  textClassName = 'text-xs',
  alt,
}: UserAvatarProps) {
  const storedAvatar = usePersonalAvatar();
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const candidateSrc = storedAvatar || photoUrl || null;
  const activeSrc = candidateSrc && candidateSrc !== failedSrc ? candidateSrc : null;
  const initials = getInitials(name);
  const label = alt || `${name || 'Student'} profile avatar`;

  if (activeSrc) {
    return (
      <span
        className={`${className} rounded-full overflow-hidden ring-1 ring-[#CFC7B9] dark:ring-[#4A524C] bg-[#E5EFE8] dark:bg-[#2A3B31] inline-flex items-center justify-center shrink-0 select-none`}
      >
        <img
          src={activeSrc}
          alt={label}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(activeSrc)}
          className="w-full h-full object-cover object-top"
        />
      </span>
    );
  }

  return (
    <span
      role="img"
      aria-label={label}
      className={`${className} rounded-full bg-[#E5EFE8] dark:bg-[#2A3B31] text-[#1F4432] dark:text-[#D7EBDF] ring-1 ring-[#C5DACB] dark:ring-[#3E5848] font-semibold ${textClassName} inline-flex items-center justify-center shrink-0 select-none`}
    >
      {initials}
    </span>
  );
}
