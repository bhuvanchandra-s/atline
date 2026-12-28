import { getInitials } from '../lib/theme.ts';
import type { PresenceStatus } from '../shared/types.ts';
import { usePreferencesStore } from '../store/usePreferencesStore.ts';

interface AvatarProps {
  name: string;
  color: string;
  userId?: string;
  src?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  status?: PresenceStatus;
  showPresence?: boolean;
  isGroup?: boolean;
  ringColor?: string;
  className?: string;
}

const SIZE_MAP = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-[11px]',
  md: 'h-10 w-10 text-xs',
  lg: 'h-11 w-11 text-sm',
  xl: 'h-16 w-16 text-lg',
};

const DOT_MAP = {
  xs: 'h-2 w-2 border-[1.5px]',
  sm: 'h-2.5 w-2.5 border-2',
  md: 'h-2.5 w-2.5 border-2',
  lg: 'h-3 w-3 border-2',
  xl: 'h-3.5 w-3.5 border-2',
};

function isSafeImageSrc(url?: string | null): url is string {
  if (!url) return false;
  return (
    url.startsWith('data:image/') ||
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    url.startsWith('/')
  );
}

export function Avatar({
  name,
  color,
  userId,
  src,
  size = 'md',
  status,
  showPresence = false,
  isGroup = false,
  ringColor = 'border-white',
  className = '',
}: AvatarProps) {
  const storedPhoto = usePreferencesStore((s) =>
    userId ? s.userProfiles[userId]?.photoDataUrl : undefined,
  );
  const candidate = src !== undefined ? src : storedPhoto;
  const imageSrc = !isGroup && isSafeImageSrc(candidate) ? candidate : null;

  const showDot = showPresence && status === 'online';
  const showAway = showPresence && status === 'away';
  const shapeClass = isGroup ? 'rounded-2xl' : 'rounded-full';

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {imageSrc ? (
        <img
          src={imageSrc}
          alt={name}
          className={`${SIZE_MAP[size]} ${shapeClass} object-cover select-none bg-[#F3F4F6] ring-1 ring-black/5`}
        />
      ) : (
        <div
          className={`${SIZE_MAP[size]} ${shapeClass} flex items-center justify-center font-display font-semibold text-white select-none shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]`}
          style={{ backgroundColor: color }}
          aria-hidden="true"
        >
          {getInitials(name)}
        </div>
      )}
      {showDot && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 ${DOT_MAP[size]} rounded-full bg-emerald-500 ${ringColor}`}
          title="Online"
        />
      )}
      {showAway && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 ${DOT_MAP[size]} rounded-full bg-amber-400 ${ringColor}`}
          title="Away"
        />
      )}
    </div>
  );
}
