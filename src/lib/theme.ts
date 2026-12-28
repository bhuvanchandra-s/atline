import type { ThemeColorKey } from '../shared/types.ts';

export interface AccentThemeTokens {
  label: string;
  swatch: string;
  softBg: string;
  border: string;
  text: string;
  barBg: string;
  buttonBg: string;
  buttonHover: string;
  bubbleBg: string;
}

// Fresh Porcelain & Cobalt theme accents mapped cleanly onto existing DB enum keys
export const BUBBLE_THEMES: Record<ThemeColorKey, AccentThemeTokens> = {
  emerald: {
    label: 'Cobalt',
    swatch: '#2563EB',
    softBg: 'bg-[#EFF6FF]',
    border: 'border-[#BFDBFE]',
    text: 'text-[#1D4ED8]',
    barBg: 'bg-[#2563EB]',
    buttonBg: 'bg-[#2563EB]',
    buttonHover: 'hover:bg-[#1D4ED8]',
    bubbleBg: 'bg-[#2563EB]',
  },
  indigo: {
    label: 'Violet',
    swatch: '#6366F1',
    softBg: 'bg-[#EEF2FF]',
    border: 'border-[#C7D2FE]',
    text: 'text-[#4338CA]',
    barBg: 'bg-[#6366F1]',
    buttonBg: 'bg-[#6366F1]',
    buttonHover: 'hover:bg-[#4F46E5]',
    bubbleBg: 'bg-[#4F46E5]',
  },
  ocean: {
    label: 'Teal',
    swatch: '#0D9488',
    softBg: 'bg-[#F0FDFA]',
    border: 'border-[#99F6E4]',
    text: 'text-[#0F766E]',
    barBg: 'bg-[#0D9488]',
    buttonBg: 'bg-[#0D9488]',
    buttonHover: 'hover:bg-[#0F766E]',
    bubbleBg: 'bg-[#0F766E]',
  },
  amber: {
    label: 'Slate',
    swatch: '#334155',
    softBg: 'bg-[#F1F5F9]',
    border: 'border-[#CBD5E1]',
    text: 'text-[#1E293B]',
    barBg: 'bg-[#334155]',
    buttonBg: 'bg-[#0F172A]',
    buttonHover: 'hover:bg-[#1E293B]',
    bubbleBg: 'bg-[#1E293B]',
  },
  rose: {
    label: 'Coral',
    swatch: '#E11D48',
    softBg: 'bg-[#FFF1F2]',
    border: 'border-[#FECDD3]',
    text: 'text-[#BE123C]',
    barBg: 'bg-[#E11D48]',
    buttonBg: 'bg-[#E11D48]',
    buttonHover: 'hover:bg-[#BE123C]',
    bubbleBg: 'bg-[#BE123C]',
  },
};

export const QUICK_EMOJIS = ['👍', '❤️', '😂', '🔥', '✅', '🎉', '🙌', '👀', '💡', '🚀'];

const AVATAR_TONES = [
  '#2563EB',
  '#0D9488',
  '#6366F1',
  '#334155',
  '#E11D48',
  '#0284C7',
];

export function getSenderAvatarTone(senderId: string, fallback?: string): string {
  if (fallback && /^#[0-9a-f]{6}$/i.test(fallback)) return fallback;
  let hash = 0;
  for (let i = 0; i < senderId.length; i++) {
    hash = (hash * 31 + senderId.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatTimeShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDateDivider(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const dateKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  if (todayKey === dateKey) return 'Today';

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yKey = `${yesterday.getFullYear()}-${yesterday.getMonth()}-${yesterday.getDate()}`;
  if (yKey === dateKey) return 'Yesterday';

  return date.toLocaleDateString([], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function getDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function formatListTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 60_000) return 'now';
  if (diffMs < 86_400_000 && date.getDate() === now.getDate()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  if (diffMs < 7 * 86_400_000) {
    return date.toLocaleDateString([], { weekday: 'short' });
  }
  return date.toLocaleDateString([], { day: '2-digit', month: 'short' });
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatLastSeen(iso: string | null): string {
  if (!iso) return 'Hidden';
  const date = new Date(iso);
  const diffMins = Math.floor((Date.now() - date.getTime()) / 60_000);
  if (diffMins < 1) return 'Active now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHrs = Math.floor(diffMins / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  return date.toLocaleDateString([], { day: 'numeric', month: 'short' });
}
