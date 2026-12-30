import { create } from 'zustand';

export type WallpaperId =
  | 'paper'
  | 'warm-linen'
  | 'dots'
  | 'grid'
  | 'contour'
  | 'mist'
  | 'sage'
  | 'sand';

export type DensityMode = 'comfortable' | 'compact';
export type FontSizeMode = 'small' | 'default' | 'large';
export type VisibilityScope = 'everyone' | 'team' | 'nobody';
export type DisappearingMode = 'off' | '24h' | '7d' | '90d';
export type NotificationTone = 'minimal' | 'chime' | 'wood' | 'silent';
export type BackupFrequency = 'off' | 'daily' | 'weekly' | 'monthly';
export type AppLanguage = 'en-US' | 'en-GB' | 'hi' | 'es' | 'fr' | 'ja' | 'de';
export type GenderOption = 'male' | 'female' | 'other' | '';

export interface UserProfileExtra {
  photoDataUrl?: string;
  bio?: string;
  gender?: GenderOption;
  phoneNumber?: string;
}

export interface ChatWallpaperOverride {
  presetId?: WallpaperId;
  customImageUrl?: string | null;
  opacity?: number; // 0.2 .. 1
}

export interface PreferencesState {
  // Chats & Wallpaper
  wallpaperId: WallpaperId;
  wallpaperOpacity: number; // 0.25 .. 1
  density: DensityMode;
  fontSize: FontSizeMode;
  enterToSend: boolean;
  spellCheck: boolean;
  slashCommands: boolean;
  alwaysShowTimestamps: boolean;
  keepChatsArchived: boolean;

  // Privacy
  lastSeenVisibility: VisibilityScope;
  typingIndicators: boolean;
  profilePhotoVisibility: VisibilityScope;
  groupAddPermission: 'everyone' | 'admins';
  disappearingMessages: DisappearingMode;
  screenLockEnabled: boolean;
  screenLockTimeoutMin: 1 | 5 | 15;

  // Notifications
  desktopNotifications: boolean;
  messageSounds: boolean;
  notificationTone: NotificationTone;
  groupAlerts: boolean;
  mentionsOnly: boolean;
  pollAlerts: boolean;
  callRingtone: boolean;
  showMessagePreview: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;

  // Backup & Storage
  autoBackupFreq: BackupFrequency;
  backupIncludeMedia: boolean;
  lastBackupAt: string | null;
  autoDownloadPhotos: boolean;
  autoDownloadAudio: boolean;
  autoDownloadDocs: boolean;
  autoDownloadVideo: boolean;

  // Voice & Video
  selectedMicId: string;
  selectedCameraId: string;
  noiseSuppression: boolean;
  echoCancellation: boolean;
  hdVideo: boolean;
  muteOnJoin: boolean;

  // Accessibility & Language
  language: AppLanguage;
  reducedMotion: boolean;
  highContrastBorders: boolean;
  linkPreviews: boolean;
  screenReaderAlerts: boolean;

  // Per-user profile extras (photo, bio, gender)
  userProfiles: Record<string, UserProfileExtra>;

  // Per-conversation wallpaper overrides (preset or gallery image)
  chatWallpapers: Record<string, ChatWallpaperOverride>;

  updatePref: <K extends keyof PreferencesData>(key: K, value: PreferencesData[K]) => void;
  setUserProfileExtra: (userId: string, patch: Partial<UserProfileExtra>) => void;
  setChatWallpaper: (conversationId: string, patch: ChatWallpaperOverride | null) => void;
  resetPreferences: () => void;
}

type PreferencesData = Omit<
  PreferencesState,
  'updatePref' | 'setUserProfileExtra' | 'setChatWallpaper' | 'resetPreferences'
>;

const STORAGE_KEY = 'nexuschat.preferences.v2';

export const DEFAULT_PREFERENCES: PreferencesData = {
  wallpaperId: 'paper',
  wallpaperOpacity: 0.7,
  density: 'comfortable',
  fontSize: 'default',
  enterToSend: true,
  spellCheck: true,
  slashCommands: true,
  alwaysShowTimestamps: false,
  keepChatsArchived: true,

  lastSeenVisibility: 'team',
  typingIndicators: true,
  profilePhotoVisibility: 'everyone',
  groupAddPermission: 'everyone',
  disappearingMessages: 'off',
  screenLockEnabled: false,
  screenLockTimeoutMin: 5,

  desktopNotifications: true,
  messageSounds: true,
  notificationTone: 'minimal',
  groupAlerts: true,
  mentionsOnly: false,
  pollAlerts: true,
  callRingtone: true,
  showMessagePreview: true,
  quietHoursEnabled: false,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:30',

  autoBackupFreq: 'weekly',
  backupIncludeMedia: true,
  lastBackupAt: null,
  autoDownloadPhotos: true,
  autoDownloadAudio: true,
  autoDownloadDocs: true,
  autoDownloadVideo: false,

  selectedMicId: 'default',
  selectedCameraId: 'default',
  noiseSuppression: true,
  echoCancellation: true,
  hdVideo: true,
  muteOnJoin: false,

  language: 'en-US',
  reducedMotion: false,
  highContrastBorders: false,
  linkPreviews: true,
  screenReaderAlerts: true,

  userProfiles: {},
  chatWallpapers: {},
};

function loadSavedPreferences(): PreferencesData {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<PreferencesData>;
    return { ...DEFAULT_PREFERENCES, ...parsed };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function savePreferences(data: PreferencesData) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  ...loadSavedPreferences(),

  updatePref: (key, value) => {
    set({ [key]: value } as Partial<PreferencesState>);
    const {
      updatePref: _u,
      setUserProfileExtra: _s,
      setChatWallpaper: _cw,
      resetPreferences: _r,
      ...rest
    } = get();
    savePreferences({ ...rest, [key]: value });
  },

  setUserProfileExtra: (userId, patch) => {
    if (!userId) return;
    const prevProfiles = get().userProfiles;
    const nextProfiles: Record<string, UserProfileExtra> = {
      ...prevProfiles,
      [userId]: { ...(prevProfiles[userId] ?? {}), ...patch },
    };
    set({ userProfiles: nextProfiles });
    const {
      updatePref: _u,
      setUserProfileExtra: _s,
      setChatWallpaper: _cw,
      resetPreferences: _r,
      ...rest
    } = get();
    savePreferences({ ...rest, userProfiles: nextProfiles });
  },

  setChatWallpaper: (conversationId, patch) => {
    if (!conversationId) return;
    const prev = get().chatWallpapers;
    const next: Record<string, ChatWallpaperOverride> = { ...prev };
    if (patch === null) {
      delete next[conversationId];
    } else {
      next[conversationId] = { ...(prev[conversationId] ?? {}), ...patch };
    }
    set({ chatWallpapers: next });
    const {
      updatePref: _u,
      setUserProfileExtra: _s,
      setChatWallpaper: _cw,
      resetPreferences: _r,
      ...rest
    } = get();
    savePreferences({ ...rest, chatWallpapers: next });
  },

  resetPreferences: () => {
    const keepProfiles = get().userProfiles;
    const next = { ...DEFAULT_PREFERENCES, userProfiles: keepProfiles, chatWallpapers: {} };
    set(next);
    savePreferences(next);
  },
}));

/**
 * Safely validates, center-crops, and compresses an uploaded image file to a
 * 256×256 JPEG data URL so it renders crisply as a profile avatar everywhere.
 */
export async function resizeImageToAvatarDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (PNG, JPG, WebP, or GIF).');
  }
  if (file.size > 6 * 1024 * 1024) {
    throw new Error('Image must be smaller than 6 MB.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image.'));
      el.src = objectUrl;
    });
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable in this browser.');

    const srcSize = Math.min(img.width, img.height);
    const sx = (img.width - srcSize) / 2;
    const sy = (img.height - srcSize) / 2;
    ctx.drawImage(img, sx, sy, srcSize, srcSize, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Safely validates and resizes an imported gallery image for use as a chat wallpaper
 * so it looks crisp while fitting cleanly in client storage.
 */
export async function resizeImageToWallpaperDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select an image file (PNG, JPG, WebP).');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Wallpaper image must be smaller than 8 MB.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image.'));
      el.src = objectUrl;
    });
    const maxDim = 1080;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable in this browser.');
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.72);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const WALLPAPER_PRESETS: {
  id: WallpaperId;
  label: string;
  desc: string;
  swatchBg: string;
}[] = [
  { id: 'paper', label: 'Soft Cloud', desc: 'Crisp airy porcelain', swatchBg: '#F8FAFC' },
  { id: 'warm-linen', label: 'Alabaster', desc: 'Subtle warm cream', swatchBg: '#FAF9F6' },
  { id: 'dots', label: 'Dot Grid', desc: 'Quiet fine dots', swatchBg: '#F8FAFC' },
  { id: 'grid', label: 'Draft Grid', desc: 'Light blueprint lines', swatchBg: '#F8FAFC' },
  { id: 'contour', label: 'Contour', desc: 'Gentle ripple glow', swatchBg: '#F8FAFC' },
  { id: 'mist', label: 'Sky Mist', desc: 'Cool slate tint', swatchBg: '#F1F5F9' },
  { id: 'sage', label: 'Sage Tint', desc: 'Calm green wash', swatchBg: '#F2F7F5' },
  { id: 'sand', label: 'Warm Sand', desc: 'Soft beige wash', swatchBg: '#F7F4EF' },
];

export function getWallpaperClass(id: WallpaperId): string {
  switch (id) {
    case 'warm-linen':
      return 'wallpaper-warm-linen';
    case 'dots':
      return 'wallpaper-dots';
    case 'grid':
      return 'wallpaper-grid';
    case 'contour':
      return 'wallpaper-contour';
    case 'mist':
      return 'wallpaper-mist';
    case 'sage':
      return 'wallpaper-sage';
    case 'sand':
      return 'wallpaper-sand';
    default:
      return 'wallpaper-paper';
  }
}

export function playPreviewTone(tone: NotificationTone): void {
  if (tone === 'silent' || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (tone === 'minimal') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (tone === 'chime') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.1);
      osc.frequency.setValueAtTime(783.99, now + 0.2);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.48);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.09);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.start(now);
      osc.stop(now + 0.15);
    }
  } catch {
    // Ignore audio context errors when autoplay is blocked
  }
}
