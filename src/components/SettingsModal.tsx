import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Camera,
  Check,
  Copy,
  Download,
  Globe,
  HardDrive,
  Keyboard,
  Laptop,
  Lock,
  MessageSquare,
  Mic,
  Palette,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  Upload,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { useChatStore } from '../store/useChatStore.ts';
import {
  WALLPAPER_PRESETS,
  getWallpaperClass,
  playPreviewTone,
  resizeImageToAvatarDataUrl,
  usePreferencesStore,
  type AppLanguage,
  type BackupFrequency,
  type DisappearingMode,
  type GenderOption,
  type NotificationTone,
  type VisibilityScope,
} from '../store/usePreferencesStore.ts';
import { Avatar } from './Avatar.tsx';
import { formatFileSize, formatListTime } from '../lib/theme.ts';
import { getProfileHandle, toHandle } from '../lib/handles.ts';
import { signInWithGoogle } from '../lib/firebase.ts';
import { HandleAvailabilityHint } from './HandleAvailabilityHint.tsx';

const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

type SettingsTab =
  | 'profile'
  | 'privacy'
  | 'chats'
  | 'notifications'
  | 'storage'
  | 'devices'
  | 'shortcuts'
  | 'language';

const AVATAR_SWATCHES = [
  '#2563EB',
  '#0D9488',
  '#6366F1',
  '#334155',
  '#E11D48',
  '#0284C7',
  '#0F172A',
  '#D97706',
];

const NAV_GROUPS: {
  heading: string;
  items: { id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }>; keywords: string }[];
}[] = [
  {
    heading: 'Account',
    items: [
      { id: 'profile', label: 'Profile & Account', icon: User, keywords: 'name bio about email avatar google switch' },
      { id: 'privacy', label: 'Privacy & Security', icon: Shield, keywords: 'read receipts last seen typing photo lock disappearing' },
    ],
  },
  {
    heading: 'Preferences',
    items: [
      { id: 'chats', label: 'Chats & Wallpaper', icon: Palette, keywords: 'wallpaper background density font enter send theme dots grid' },
      { id: 'notifications', label: 'Notifications', icon: Bell, keywords: 'sound tone chime quiet hours desktop preview mentions' },
      { id: 'storage', label: 'Backup & Storage', icon: HardDrive, keywords: 'backup export import restore cache auto download space' },
      { id: 'devices', label: 'Voice, Video & Devices', icon: Mic, keywords: 'microphone camera hd noise echo linked sessions' },
    ],
  },
  {
    heading: 'System',
    items: [
      { id: 'shortcuts', label: 'Keyboard Shortcuts', icon: Keyboard, keywords: 'keys hotkeys slash command' },
      { id: 'language', label: 'Language & Access', icon: Globe, keywords: 'language english motion contrast links version' },
    ],
  },
];

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
        checked ? 'bg-[#111111]' : 'bg-[#CBD5E1]'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-[21px]' : 'translate-x-[3px]'
        }`}
      />
    </button>
  );
}

function SettingRow({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="py-3.5 flex items-center justify-between gap-6 border-b border-[#EDEDED] last:border-b-0">
      <div className="min-w-0">
        <div className="text-[13.5px] font-medium text-[#111111]">{title}</div>
        {description && (
          <div className="text-[12px] text-[#6B7280] mt-0.5 leading-snug">
            {description}
          </div>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function SectionHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="pb-4 mb-2 border-b border-[#EDEDED]">
      <h2 className="font-display font-bold text-[19px] tracking-tight text-[#111111]">
        {title}
      </h2>
      <p className="text-[12.5px] text-[#6B7280] mt-0.5">{description}</p>
    </div>
  );
}

const selectCls =
  'h-8.5 px-2.5 rounded-xl border border-[#EDEDED] bg-[#F5F5F5] hover:bg-[#EDEDED] text-[12.5px] font-medium text-[#111111] focus:border-[#111111]/50 focus:outline-none cursor-pointer';

export function SettingsModal() {
  const open = useChatStore((s) => s.settingsOpen);
  const setOpen = useChatStore((s) => s.setSettingsOpen);
  const me = useChatStore((s) => s.me);
  const profiles = useChatStore((s) => s.profiles);
  const conversations = useChatStore((s) => s.conversations);
  const messagesByConv = useChatStore((s) => s.messagesByConv);
  const bookmarks = useChatStore((s) => s.bookmarks);
  const switchUser = useChatStore((s) => s.switchUser);
  const authMode = useChatStore((s) => s.authMode);
  const setGlobalReadReceiptMode = useChatStore((s) => s.setGlobalReadReceiptMode);
  const setChatReadReceiptMode = useChatStore((s) => s.setChatReadReceiptMode);
  const updateProfile = useChatStore((s) => s.updateProfile);
  const deleteAccount = useChatStore((s) => s.deleteAccount);
  const showToast = useChatStore((s) => s.showToast);

  const prefs = usePreferencesStore();

  const [tab, setTab] = useState<SettingsTab>('profile');
  const [search, setSearch] = useState('');
  const [nameDraft, setNameDraft] = useState('');
  const [handleDraft, setHandleDraft] = useState('');
  const [emailDraft, setEmailDraft] = useState('');
  const [colorDraft, setColorDraft] = useState('#2563EB');
  const [bioDraft, setBioDraft] = useState('');
  const [genderDraft, setGenderDraft] = useState<GenderOption>('');
  const [photoDraft, setPhotoDraft] = useState<string | undefined>(undefined);
  const [savingProfile, setSavingProfile] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [mics, setMics] = useState<{ id: string; label: string }[]>([]);
  const [cams, setCams] = useState<{ id: string; label: string }[]>([]);
  const [notifPerm, setNotifPerm] = useState<string>('default');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open && me) {
      setNameDraft(me.displayName);
      setHandleDraft(getProfileHandle(me));
      setEmailDraft(me.email ?? '');
      setColorDraft(me.avatarColor);
      setBioDraft(me.bio ?? '');
      setGenderDraft((me.gender as GenderOption) ?? '');
      setPhotoDraft(me.avatarUrl ?? undefined);
    }
  }, [open, me]);

  useEffect(() => {
    if (!open) return;
    if (typeof Notification !== 'undefined') {
      setNotifPerm(Notification.permission);
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  useEffect(() => {
    if (!open || tab !== 'devices') return;
    if (!navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((list) => {
        setMics(
          list
            .filter((d) => d.kind === 'audioinput')
            .map((d, i) => ({ id: d.deviceId || `mic-${i}`, label: d.label || `Microphone ${i + 1}` })),
        );
        setCams(
          list
            .filter((d) => d.kind === 'videoinput')
            .map((d, i) => ({ id: d.deviceId || `cam-${i}`, label: d.label || `Camera ${i + 1}` })),
        );
      })
      .catch(() => {});
  }, [open, tab]);

  const storageStats = useMemo(() => {
    let textBytes = 0;
    let photoBytes = 0;
    let audioBytes = 0;
    let fileBytes = 0;
    let messageCount = 0;
    for (const page of Object.values(messagesByConv)) {
      for (const m of page.items) {
        messageCount += 1;
        textBytes += (m.content?.length ?? 0) * 2 + 240;
        for (const a of m.attachments) {
          const sz = Math.max(0, a.size || 0);
          if (a.mimeType.startsWith('image/')) photoBytes += sz;
          else if (a.mimeType.startsWith('audio/')) audioBytes += sz;
          else fileBytes += sz;
        }
      }
    }
    const total = Math.max(1, textBytes + photoBytes + audioBytes + fileBytes);
    return { textBytes, photoBytes, audioBytes, fileBytes, total, messageCount };
  }, [messagesByConv]);

  const overrideConvs = useMemo(
    () => conversations.filter((c) => c.myReadReceiptMode !== 'INHERIT'),
    [conversations],
  );

  const filteredNavGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return NAV_GROUPS;
    return NAV_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.keywords.toLowerCase().includes(q),
      ),
    })).filter((g) => g.items.length > 0);
  }, [search]);

  if (!open || !me) return null;

  const isGlobalReceiptsOn = me.defaultReadReceiptMode === 'ON';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim()) return;
    const cleanHandle = toHandle(handleDraft);
    if (cleanHandle.length < 3) {
      showToast('Handle must be at least 3 letters or numbers.', 'error');
      return;
    }
    setSavingProfile(true);
    const result = await updateProfile({
      displayName: nameDraft.trim(),
      handle: cleanHandle,
      email: emailDraft.trim().toLowerCase(),
      bio: bioDraft.trim(),
      gender: genderDraft,
      avatarUrl: photoDraft ?? null,
      avatarColor: colorDraft,
    });
    if (result.ok) {
      prefs.setUserProfileExtra(me.id, {
        photoDataUrl: photoDraft,
        bio: bioDraft.trim(),
        gender: genderDraft,
      });
    }
    setSavingProfile(false);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageToAvatarDataUrl(file);
      setPhotoDraft(dataUrl);
      await updateProfile({ avatarUrl: dataUrl });
      prefs.setUserProfileExtra(me.id, { photoDataUrl: dataUrl });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load image.', 'error');
    }
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(me.id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
      showToast('Account ID copied', 'success');
    } catch {
      showToast(me.id, 'info');
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      const cred = await signInWithGoogle();
      const token = await cred.user.getIdToken();
      await fetch(`${API_BASE}/api/auth/sync`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      showToast(`Connected Google account: ${cred.user.email}`, 'success');
    } catch {
      showToast('Google sign-in popup was closed or unavailable.', 'info');
    }
  };

  const handleRequestNotifPermission = async () => {
    if (typeof Notification === 'undefined') {
      showToast('Browser notifications are not supported here.', 'info');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotifPerm(result);
      showToast(
        result === 'granted'
          ? 'Desktop notifications enabled'
          : 'Notifications remain blocked in browser settings',
        result === 'granted' ? 'success' : 'info',
      );
    } catch {
      showToast('Could not request notification permission.', 'info');
    }
  };

  const handleExportBackup = () => {
    const payload = {
      app: 'Atline',
      version: '2.0',
      exportedAt: new Date().toISOString(),
      account: {
        id: me.id,
        displayName: me.displayName,
        roleTitle: me.roleTitle,
        email: me.email,
        defaultReadReceiptMode: me.defaultReadReceiptMode,
      },
      preferences: {
        wallpaperId: prefs.wallpaperId,
        wallpaperOpacity: prefs.wallpaperOpacity,
        density: prefs.density,
        fontSize: prefs.fontSize,
        enterToSend: prefs.enterToSend,
        lastSeenVisibility: prefs.lastSeenVisibility,
        typingIndicators: prefs.typingIndicators,
        disappearingMessages: prefs.disappearingMessages,
        notificationTone: prefs.notificationTone,
        quietHoursEnabled: prefs.quietHoursEnabled,
        autoBackupFreq: prefs.autoBackupFreq,
        language: prefs.language,
      },
      conversations: conversations.map((c) => ({
        id: c.id,
        name: c.name,
        folderKey: c.folderKey,
        type: c.type,
        pinned: c.pinned,
        muted: c.muted,
        archived: c.archived,
        myReadReceiptMode: c.myReadReceiptMode,
      })),
      messages: Object.fromEntries(
        Object.entries(messagesByConv).map(([cid, page]) => [
          cid,
          page.items.map((m) => ({
            id: m.id,
            senderName: m.senderName,
            type: m.type,
            content: m.content,
            createdAt: m.createdAt,
            attachments: prefs.backupIncludeMedia ? m.attachments : [],
          })),
        ]),
      ),
      bookmarksCount: bookmarks.length,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `atline-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    prefs.updatePref('lastBackupAt', new Date().toISOString());
    showToast('Backup snapshot downloaded', 'success');
  };

  const handleRestoreBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as {
          app?: string;
          exportedAt?: string;
          conversations?: unknown[];
          preferences?: Partial<Record<string, unknown>>;
        };
        if ((parsed.app !== 'Atline' && parsed.app !== 'NexusChat') || !Array.isArray(parsed.conversations)) {
          showToast('Invalid Atline backup file.', 'error');
          return;
        }
        if (parsed.preferences) {
          const p = parsed.preferences;
          if (typeof p.wallpaperId === 'string') {
            prefs.updatePref('wallpaperId', p.wallpaperId as typeof prefs.wallpaperId);
          }
          if (typeof p.density === 'string') {
            prefs.updatePref('density', p.density as typeof prefs.density);
          }
          if (typeof p.fontSize === 'string') {
            prefs.updatePref('fontSize', p.fontSize as typeof prefs.fontSize);
          }
          if (typeof p.enterToSend === 'boolean') {
            prefs.updatePref('enterToSend', p.enterToSend);
          }
          if (typeof p.notificationTone === 'string') {
            prefs.updatePref('notificationTone', p.notificationTone as NotificationTone);
          }
        }
        showToast(
          `Verified backup from ${parsed.exportedAt?.slice(0, 10) ?? 'file'} (${parsed.conversations.length} chats) — preferences restored`,
          'success',
        );
      } catch {
        showToast('Could not read backup JSON file.', 'error');
      }
    };
    reader.readAsText(file);
  };

  const handleClearCache = () => {
    prefs.resetPreferences();
    showToast('Local cache and display preferences reset', 'info');
  };

  const profileDirty =
    nameDraft.trim() !== me.displayName ||
    toHandle(handleDraft) !== getProfileHandle(me) ||
    emailDraft.trim().toLowerCase() !== (me.email ?? '').toLowerCase() ||
    colorDraft !== me.avatarColor ||
    bioDraft.trim() !== (me.bio ?? '') ||
    genderDraft !== ((me.gender as GenderOption) ?? '') ||
    photoDraft !== (me.avatarUrl ?? undefined);

  return (
    <div
      className="fixed inset-0 bg-[#111111]/40 backdrop-blur-[3px] flex items-center justify-center p-3 sm:p-6 z-50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="bg-white rounded-2xl border border-[#EDEDED] shadow-2xl w-full max-w-4xl h-[86vh] max-h-[690px] flex overflow-hidden">
        {/* Left Navigation */}
        <aside className="w-[238px] shrink-0 bg-[#F8F8F8] border-r border-[#EDEDED] flex flex-col hidden sm:flex">
          <div className="p-3.5 border-b border-[#EDEDED]">
            <div className="flex items-center gap-2.5 px-1 py-1 mb-2.5">
              <Avatar
                name={me.displayName}
                color={me.avatarColor}
                src={me.avatarUrl}
                userId={me.id}
                size="sm"
                status="online"
                showPresence
                ringColor="border-[#F8F8F8]"
              />
              <div className="min-w-0">
                <div className="text-[13px] font-display font-semibold text-[#111111] truncate">
                  {me.displayName}
                </div>
                <div className="text-[11px] font-mono text-[#6B7280] truncate">
                  @{getProfileHandle(me)}
                </div>
              </div>
            </div>

            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#9CA3AF] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search settings…"
                aria-label="Search settings"
                className="w-full h-8 pl-8 pr-2.5 rounded-xl bg-white border border-[#EDEDED] focus:border-[#111111]/40 text-[12px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
              />
            </div>
          </div>

          <nav className="flex-1 overflow-y-auto thin-scroll p-2.5 space-y-4">
            {filteredNavGroups.map((group) => (
              <div key={group.heading}>
                <div className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                  {group.heading}
                </div>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => setTab(item.id)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[12.5px] transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-[#111111] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-[#EDEDED]'
                            : 'text-[#475569] hover:bg-white/70 hover:text-[#111111]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="p-3.5 border-t border-[#EDEDED] text-[11px] text-[#9CA3AF] flex items-center justify-between">
            <span>Atline v2.0</span>
            <button onClick={handleClearCache} className="hover:text-[#111111] cursor-pointer">
              Reset
            </button>
          </div>
        </aside>

        {/* Right Pane */}
        <div className="flex-1 min-w-0 flex flex-col bg-white">
          <div className="h-14 shrink-0 px-6 border-b border-[#EDEDED] flex items-center justify-between gap-3">
            <select
              value={tab}
              onChange={(e) => setTab(e.target.value as SettingsTab)}
              aria-label="Settings section"
              className="sm:hidden h-8.5 px-2.5 rounded-xl border border-[#EDEDED] text-xs font-medium text-[#111111]"
            >
              {NAV_GROUPS.flatMap((g) => g.items).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <div className="hidden sm:block text-[13px] font-medium text-[#6B7280]">
              {NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === tab)?.label}
            </div>
            <button
              onClick={() => setOpen(false)}
              className="h-8 w-8 rounded-xl text-[#9CA3AF] hover:bg-[#EDEDED] hover:text-[#111111] flex items-center justify-center cursor-pointer"
              aria-label="Close settings"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto thin-scroll px-6 sm:px-9 py-6">
            <div className="max-w-xl">
              {tab === 'profile' && (
                <div>
                  <SectionHeading
                    title="Profile & Account"
                    description="Upload your photo, write a bio, choose your gender, and manage sign-in."
                  />

                  <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-5 pt-2 pb-6 border-b border-[#EDEDED]">
                    <div className="flex items-start gap-4">
                      <div className="relative shrink-0">
                        <Avatar
                          name={nameDraft || me.displayName}
                          color={colorDraft}
                          src={photoDraft ?? null}
                          size="xl"
                          status="online"
                          showPresence
                        />
                        <button
                          type="button"
                          onClick={() => photoInputRef.current?.click()}
                          title="Upload profile photo"
                          aria-label="Upload profile photo"
                          className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-[#111111] hover:bg-[#262626] text-white border-2 border-white flex items-center justify-center cursor-pointer shadow-sm"
                        >
                          <Camera className="h-3.5 w-3.5" />
                        </button>
                        <input
                          ref={photoInputRef}
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handlePhotoUpload(e)}
                          className="hidden"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => photoInputRef.current?.click()}
                            className="px-3 py-1.5 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-[12px] font-medium cursor-pointer"
                          >
                            {photoDraft ? 'Change photo' : 'Upload photo'}
                          </button>
                          {photoDraft && (
                            <button
                              type="button"
                              onClick={() => {
                                setPhotoDraft(undefined);
                                void updateProfile({ avatarUrl: null });
                                prefs.setUserProfileExtra(me.id, { photoDataUrl: undefined });
                              }}
                              className="px-3 py-1.5 rounded-full border border-[#EDEDED] hover:bg-rose-50 hover:text-rose-600 text-[12px] font-medium text-[#6B7280] cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>

                        <div>
                          <div className="text-[11px] text-[#6B7280] mb-1.5">Fallback avatar color</div>
                          <div className="flex flex-wrap items-center gap-2">
                            {AVATAR_SWATCHES.map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() => setColorDraft(hex)}
                                className={`h-5 w-5 rounded-full cursor-pointer transition-transform hover:scale-110 ${
                                  colorDraft === hex ? 'ring-2 ring-offset-2 ring-[#111111]' : ''
                                }`}
                                style={{ backgroundColor: hex }}
                                aria-label={`Select color ${hex}`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-[12px] font-medium text-[#6B7280] mb-1">Display name</label>
                        <input
                          type="text"
                          value={nameDraft}
                          onChange={(e) => setNameDraft(e.target.value)}
                          maxLength={60}
                          className="w-full h-9.5 px-3 rounded-xl bg-[#F3F4F6] border border-transparent focus:border-[#111111]/40 focus:bg-white text-[13.5px] text-[#111111] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[12px] font-medium text-[#6B7280] mb-1">Public @handle</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] text-[13px]">@</span>
                          <input
                            type="text"
                            value={handleDraft}
                            onChange={(e) => setHandleDraft(e.target.value.replace(/\s+/g, ''))}
                            maxLength={32}
                            placeholder="yourhandle"
                            className="w-full h-9.5 pl-7 pr-3 rounded-xl bg-[#F3F4F6] border border-transparent focus:border-[#111111]/40 focus:bg-white text-[13.5px] font-mono text-[#111111] focus:outline-none"
                          />
                        </div>
                        <HandleAvailabilityHint
                          value={handleDraft}
                          currentHandle={getProfileHandle(me)}
                          onSelectSuggestion={(sug) => setHandleDraft(sug)}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[12px] font-medium text-[#6B7280] mb-1">Email address</label>
                      <input
                        type="email"
                        value={emailDraft}
                        onChange={(e) => setEmailDraft(e.target.value)}
                        maxLength={160}
                        placeholder="you@domain.com"
                        className="w-full h-9.5 px-3 rounded-xl bg-[#F3F4F6] border border-transparent focus:border-[#111111]/40 focus:bg-white text-[13.5px] text-[#111111] focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[12px] font-medium text-[#6B7280]">Bio</label>
                        <span className="text-[11px] font-mono text-[#9CA3AF]">{bioDraft.length}/140</span>
                      </div>
                      <textarea
                        value={bioDraft}
                        onChange={(e) => setBioDraft(e.target.value)}
                        maxLength={140}
                        rows={2}
                        placeholder="Add a short bio so people know who you are…"
                        className="w-full px-3 py-2 rounded-xl bg-[#F3F4F6] border border-transparent focus:border-[#111111]/40 focus:bg-white text-[13px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none resize-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[12px] font-medium text-[#6B7280] mb-1.5">Gender</label>
                      <div className="grid grid-cols-4 gap-2">
                        {(
                          [
                            { value: 'male', label: 'Male' },
                            { value: 'female', label: 'Female' },
                            { value: 'other', label: 'Other' },
                            { value: '', label: 'Unset' },
                          ] as { value: GenderOption; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => setGenderDraft(opt.value)}
                            className={`h-9 rounded-xl border text-[12.5px] font-medium cursor-pointer transition-colors ${
                              genderDraft === opt.value
                                ? 'bg-[#111111] border-[#111111] text-white'
                                : 'bg-white border-[#EDEDED] text-[#4B5563] hover:bg-[#F8F8F8]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[12px] text-[#6B7280] truncate">{me.email}</span>
                      <button
                        type="submit"
                        disabled={!profileDirty || savingProfile}
                        className="px-4 py-1.5 rounded-full bg-[#111111] hover:bg-[#262626] disabled:opacity-35 text-white text-[12.5px] font-medium cursor-pointer"
                      >
                        {savingProfile ? 'Saving…' : 'Save changes'}
                      </button>
                    </div>
                  </form>

                  <SettingRow title="Account ID" description="Your unique identifier in this workspace.">
                    <button
                      onClick={() => void handleCopyId()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#EDEDED] hover:bg-[#F3F4F6] text-[11.5px] font-mono text-[#475569] cursor-pointer"
                    >
                      <span>{me.id}</span>
                      {copiedId ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    </button>
                  </SettingRow>

                  <SettingRow title="Google account sync" description="Connect a Firebase Auth Google account for cloud sign-in.">
                    <button
                      onClick={() => void handleGoogleSignIn()}
                      className="px-3.5 py-1.5 rounded-xl border border-[#EDEDED] hover:bg-[#F3F4F6] text-[12px] font-medium text-[#111111] cursor-pointer"
                    >
                      Connect Google
                    </button>
                  </SettingRow>

                  {authMode === 'demo' && (
                    <SettingRow title="Switch workspace profile" description="Jump between seeded accounts to test multi-user behavior.">
                      <select value={me.id} onChange={(e) => void switchUser(e.target.value)} className={selectCls}>
                        {profiles.map((p) => (
                          <option key={p.id} value={p.id}>{p.displayName}</option>
                        ))}
                      </select>
                    </SettingRow>
                  )}

                  {/* Danger Zone: Permanent Account Deletion */}
                  <div className="mt-6 pt-5 border-t border-rose-100">
                    <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 space-y-3">
                      <div>
                        <h3 className="text-[13.5px] font-semibold text-rose-700">Delete account</h3>
                        <p className="text-[12px] text-rose-600/90 mt-0.5 leading-snug">
                          {authMode === 'demo'
                            ? 'Demo accounts cannot be deleted. Create a real account to test deletion.'
                            : 'Permanently delete your account, @handle, saved stickers, messages, and sessions. This cannot be undone.'}
                        </p>
                      </div>
                      {authMode !== 'demo' && !deleteDialogOpen && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteConfirmText('');
                            setDeleteDialogOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[12px] font-semibold cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete my account</span>
                        </button>
                      )}
                      {authMode !== 'demo' && deleteDialogOpen && (
                        <div className="space-y-2.5 pt-1">
                          <label className="block text-[11.5px] font-medium text-rose-700">
                            Type <span className="font-mono font-bold">DELETE</span> to permanently erase @{getProfileHandle(me)}
                          </label>
                          <input
                            type="text"
                            value={deleteConfirmText}
                            onChange={(e) => setDeleteConfirmText(e.target.value)}
                            placeholder="DELETE"
                            className="w-full h-9 px-3 rounded-xl bg-white border border-rose-300 text-[13px] font-mono text-[#111111] focus:outline-none"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={deleteConfirmText.trim() !== 'DELETE' || deletingAccount}
                              onClick={async () => {
                                setDeletingAccount(true);
                                try {
                                  await deleteAccount();
                                } finally {
                                  setDeletingAccount(false);
                                }
                              }}
                              className="px-4 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-[12px] font-semibold cursor-pointer"
                            >
                              {deletingAccount ? 'Deleting…' : 'Confirm delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteDialogOpen(false);
                                setDeleteConfirmText('');
                              }}
                              className="px-3.5 py-1.5 rounded-full border border-[#E5E7EB] bg-white text-[#4B5563] text-[12px] font-medium cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'privacy' && (
                <div>
                  <SectionHeading
                    title="Privacy & Security"
                    description="Control activity visibility, manage per-chat overrides, and secure your chats."
                  />

                  <SettingRow title="Last seen & online" description="Choose who can see when you were last active.">
                    <select
                      value={prefs.lastSeenVisibility}
                      onChange={(e) => prefs.updatePref('lastSeenVisibility', e.target.value as VisibilityScope)}
                      className={selectCls}
                    >
                      <option value="everyone">Everyone</option>
                      <option value="team">Team members</option>
                      <option value="nobody">Nobody</option>
                    </select>
                  </SettingRow>

                  <SettingRow title="Profile photo visibility" description="Control who can view your avatar across chats.">
                    <select
                      value={prefs.profilePhotoVisibility}
                      onChange={(e) => prefs.updatePref('profilePhotoVisibility', e.target.value as VisibilityScope)}
                      className={selectCls}
                    >
                      <option value="everyone">Everyone</option>
                      <option value="team">Contacts only</option>
                      <option value="nobody">Nobody</option>
                    </select>
                  </SettingRow>

                  <SettingRow title="Read receipts (global default)" description="Applies only to chats without their own per-chat setting.">
                    <Toggle
                      checked={isGlobalReceiptsOn}
                      onChange={(on) => void setGlobalReadReceiptMode(on ? 'ON' : 'OFF')}
                      label="Global read receipts"
                    />
                  </SettingRow>

                  <SettingRow title="Typing indicators" description="Show when you are composing a reply.">
                    <Toggle
                      checked={prefs.typingIndicators}
                      onChange={(v) => prefs.updatePref('typingIndicators', v)}
                      label="Typing indicators"
                    />
                  </SettingRow>

                  <SettingRow title="Default disappearing messages" description="Start new threads with an automatic timer.">
                    <select
                      value={prefs.disappearingMessages}
                      onChange={(e) => prefs.updatePref('disappearingMessages', e.target.value as DisappearingMode)}
                      className={selectCls}
                    >
                      <option value="off">Off</option>
                      <option value="24h">24 hours</option>
                      <option value="7d">7 days</option>
                      <option value="90d">90 days</option>
                    </select>
                  </SettingRow>

                  <SettingRow title="Who can add me to groups" description="Limit unexpected workspace invitations.">
                    <select
                      value={prefs.groupAddPermission}
                      onChange={(e) => prefs.updatePref('groupAddPermission', e.target.value as 'everyone' | 'admins')}
                      className={selectCls}
                    >
                      <option value="everyone">Anyone in workspace</option>
                      <option value="admins">Admins only</option>
                    </select>
                  </SettingRow>

                  <SettingRow title="Screen lock" description="Require unlock after inactivity.">
                    <div className="flex items-center gap-2.5">
                      {prefs.screenLockEnabled && (
                        <select
                          value={prefs.screenLockTimeoutMin}
                          onChange={(e) => prefs.updatePref('screenLockTimeoutMin', Number(e.target.value) as 1 | 5 | 15)}
                          className="h-7.5 px-2 rounded-lg border border-[#EDEDED] text-[11.5px]"
                        >
                          <option value={1}>1 min</option>
                          <option value={5}>5 min</option>
                          <option value={15}>15 min</option>
                        </select>
                      )}
                      <Toggle checked={prefs.screenLockEnabled} onChange={(v) => prefs.updatePref('screenLockEnabled', v)} label="Screen lock" />
                    </div>
                  </SettingRow>

                  <div className="pt-5">
                    <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#6B7280] mb-2">
                      <Lock className="h-3.5 w-3.5" />
                      Per-chat privacy overrides ({overrideConvs.length})
                    </div>
                    {overrideConvs.length === 0 ? (
                      <div className="p-3.5 rounded-xl bg-[#F8F8F8] border border-[#EDEDED] text-[12px] text-[#6B7280]">
                        All conversations follow your global default. Customize any chat from its &bull;&bull;&bull; menu.
                      </div>
                    ) : (
                      <div className="rounded-xl border border-[#EDEDED] divide-y divide-[#EDEDED] overflow-hidden">
                        {overrideConvs.map((c) => (
                          <div key={c.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-[12.5px]">
                            <div className="min-w-0">
                              <span className="font-medium text-[#111111] truncate">{c.name}</span>
                              <span className="text-[#9CA3AF] ml-2 text-[11.5px]">
                                {c.myReadReceiptMode === 'ON_FOR_ALL' ? 'On' : c.myReadReceiptMode === 'MUTUAL_OFF' ? 'Mutual Off' : 'Off'}
                              </span>
                            </div>
                            <button
                              onClick={() => void setChatReadReceiptMode(c.id, 'INHERIT')}
                              className="text-[11.5px] text-[#111111] hover:underline cursor-pointer shrink-0"
                            >
                              Reset
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'chats' && (
                <div>
                  <SectionHeading
                    title="Chats & Wallpaper"
                    description="Customize chat background, spacing density, typography, and composer behavior."
                  />

                  <div className="py-4 border-b border-[#EDEDED]">
                    <div className="text-[13.5px] font-medium text-[#111111] mb-0.5">Chat wallpaper</div>
                    <div className="text-[12px] text-[#6B7280] mb-3">Applied live behind every conversation thread.</div>

                    <div className={`rounded-2xl border border-[#EDEDED] p-4 mb-3 transition-colors ${getWallpaperClass(prefs.wallpaperId)}`}>
                      <div className="flex items-end gap-2">
                        <div className="h-6 w-6 rounded-full bg-[#0D9488] text-white text-[10px] font-semibold flex items-center justify-center shrink-0">M</div>
                        <div className="text-[12.5px] text-[#111111] bg-white border border-[#EDEDED] px-3 py-1.5 rounded-2xl rounded-bl-[6px] shadow-sm">
                          So clean on {WALLPAPER_PRESETS.find((w) => w.id === prefs.wallpaperId)?.label}.
                        </div>
                      </div>
                      <div className="flex justify-end mt-2">
                        <div className="text-[12.5px] text-white bg-[#111111] px-3 py-1.5 rounded-2xl rounded-br-[6px] shadow-sm">
                          So crisp and clean!
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {WALLPAPER_PRESETS.map((wp) => {
                        const selected = prefs.wallpaperId === wp.id;
                        return (
                          <button
                            key={wp.id}
                            onClick={() => prefs.updatePref('wallpaperId', wp.id)}
                            className={`text-left rounded-xl border p-1.5 transition-all cursor-pointer ${
                              selected ? 'border-[#111111] bg-[#F3F4F6]' : 'border-[#EDEDED] hover:border-[#CBD5E1]'
                            }`}
                          >
                            <div className={`h-10 w-full rounded-lg border border-[#EDEDED] mb-1.5 ${getWallpaperClass(wp.id)}`} />
                            <div className="text-[11.5px] font-medium text-[#111111] flex items-center justify-between px-0.5">
                              <span className="truncate">{wp.label}</span>
                              {selected && <Check className="h-3 w-3 text-[#111111] shrink-0" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <SettingRow title="Message density" description="Comfortable breathing room or compact rows.">
                    <select value={prefs.density} onChange={(e) => prefs.updatePref('density', e.target.value as 'comfortable' | 'compact')} className={selectCls}>
                      <option value="comfortable">Comfortable</option>
                      <option value="compact">Compact</option>
                    </select>
                  </SettingRow>

                  <SettingRow title="Text size" description="Adjust message bubble font size.">
                    <select value={prefs.fontSize} onChange={(e) => prefs.updatePref('fontSize', e.target.value as 'small' | 'default' | 'large')} className={selectCls}>
                      <option value="small">Small</option>
                      <option value="default">Default</option>
                      <option value="large">Large</option>
                    </select>
                  </SettingRow>

                  <SettingRow title="Always show timestamps" description="Display timestamps on grouped messages too.">
                    <Toggle checked={prefs.alwaysShowTimestamps} onChange={(v) => prefs.updatePref('alwaysShowTimestamps', v)} label="Always show timestamps" />
                  </SettingRow>

                  <SettingRow title="Enter key sends message" description="When off, press Ctrl/⌘ + Enter to send.">
                    <Toggle checked={prefs.enterToSend} onChange={(v) => prefs.updatePref('enterToSend', v)} label="Enter to send" />
                  </SettingRow>

                  <SettingRow title="Slash commands (/poll, /voice, /file)" description="Show quick commands when typing / in the message bar.">
                    <Toggle checked={prefs.slashCommands} onChange={(v) => prefs.updatePref('slashCommands', v)} label="Slash commands" />
                  </SettingRow>

                  <SettingRow title="Spell check" description="Underline typos while drafting messages.">
                    <Toggle checked={prefs.spellCheck} onChange={(v) => prefs.updatePref('spellCheck', v)} label="Spell check" />
                  </SettingRow>

                  <SettingRow title="Keep chats archived" description="Leave muted archived chats tucked away.">
                    <Toggle checked={prefs.keepChatsArchived} onChange={(v) => prefs.updatePref('keepChatsArchived', v)} label="Keep chats archived" />
                  </SettingRow>
                </div>
              )}

              {tab === 'notifications' && (
                <div>
                  <SectionHeading title="Notifications" description="Choose sounds, previews, and quiet hours." />

                  <SettingRow title="Desktop notifications" description={`Browser permission: ${notifPerm}`}>
                    <div className="flex items-center gap-2">
                      {notifPerm !== 'granted' && (
                        <button
                          onClick={() => void handleRequestNotifPermission()}
                          className="px-2.5 py-1 rounded-xl border border-[#EDEDED] hover:bg-[#F3F4F6] text-[11.5px] font-medium cursor-pointer"
                        >
                          Allow
                        </button>
                      )}
                      <Toggle checked={prefs.desktopNotifications} onChange={(v) => prefs.updatePref('desktopNotifications', v)} label="Desktop notifications" />
                    </div>
                  </SettingRow>

                  <SettingRow title="Message sound & tone" description="Preview a chime for incoming messages.">
                    <div className="flex items-center gap-2">
                      <select
                        value={prefs.notificationTone}
                        onChange={(e) => {
                          const tone = e.target.value as NotificationTone;
                          prefs.updatePref('notificationTone', tone);
                          playPreviewTone(tone);
                        }}
                        className={selectCls}
                      >
                        <option value="minimal">Minimal click</option>
                        <option value="chime">Soft chime</option>
                        <option value="wood">Warm wood</option>
                        <option value="silent">Silent</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => playPreviewTone(prefs.notificationTone)}
                        className="h-8.5 w-8.5 rounded-xl border border-[#EDEDED] hover:bg-[#F3F4F6] flex items-center justify-center text-[#475569] cursor-pointer"
                        aria-label="Preview tone"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </SettingRow>

                  <SettingRow title="Show message preview" description="Hide text inside banners during screen sharing.">
                    <Toggle checked={prefs.showMessagePreview} onChange={(v) => prefs.updatePref('showMessagePreview', v)} label="Show message preview" />
                  </SettingRow>

                  <SettingRow title="Group alerts" description="Notify for messages in group chats.">
                    <Toggle checked={prefs.groupAlerts} onChange={(v) => prefs.updatePref('groupAlerts', v)} label="Group alerts" />
                  </SettingRow>

                  <SettingRow title="Mentions only in large groups" description="Silence ambient chatter unless tagged.">
                    <Toggle checked={prefs.mentionsOnly} onChange={(v) => prefs.updatePref('mentionsOnly', v)} label="Mentions only" />
                  </SettingRow>

                  <SettingRow title="Poll updates" description="Notify when polls are posted or votes close.">
                    <Toggle checked={prefs.pollAlerts} onChange={(v) => prefs.updatePref('pollAlerts', v)} label="Poll updates" />
                  </SettingRow>

                  <SettingRow title="Call ringtone" description="Play sound for incoming voice/video calls.">
                    <Toggle checked={prefs.callRingtone} onChange={(v) => prefs.updatePref('callRingtone', v)} label="Call ringtone" />
                  </SettingRow>

                  <SettingRow title="Quiet hours" description="Silence alerts during focus or rest hours.">
                    <Toggle checked={prefs.quietHoursEnabled} onChange={(v) => prefs.updatePref('quietHoursEnabled', v)} label="Quiet hours" />
                  </SettingRow>

                  {prefs.quietHoursEnabled && (
                    <div className="py-3 flex items-center gap-3 text-[12.5px] text-[#6B7280]">
                      <span>From</span>
                      <input type="time" value={prefs.quietHoursStart} onChange={(e) => prefs.updatePref('quietHoursStart', e.target.value)} className="h-8.5 px-2.5 rounded-xl border border-[#EDEDED] text-[#111111]" />
                      <span>to</span>
                      <input type="time" value={prefs.quietHoursEnd} onChange={(e) => prefs.updatePref('quietHoursEnd', e.target.value)} className="h-8.5 px-2.5 rounded-xl border border-[#EDEDED] text-[#111111]" />
                    </div>
                  )}
                </div>
              )}

              {tab === 'storage' && (
                <div>
                  <SectionHeading title="Backup & Storage" description="Export snapshots, inspect live storage usage, and manage media downloads." />

                  <div className="p-4 rounded-2xl bg-[#F8F8F8] border border-[#EDEDED] my-4">
                    <div className="flex items-baseline justify-between mb-2.5">
                      <span className="text-[12.5px] font-medium text-[#111111]">Loaded workspace storage</span>
                      <span className="text-[12px] font-mono tabular-nums text-[#6B7280]">
                        {formatFileSize(storageStats.total)} · {storageStats.messageCount} msgs
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden flex">
                      <div className="bg-[#111111]" style={{ width: `${Math.max(4, (storageStats.photoBytes / storageStats.total) * 100)}%` }} />
                      <div className="bg-[#0D9488]" style={{ width: `${(storageStats.audioBytes / storageStats.total) * 100}%` }} />
                      <div className="bg-[#6366F1]" style={{ width: `${(storageStats.fileBytes / storageStats.total) * 100}%` }} />
                      <div className="bg-[#94A3B8]" style={{ width: `${Math.max(4, (storageStats.textBytes / storageStats.total) * 100)}%` }} />
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#6B7280]">
                      <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#111111]" />Photos {formatFileSize(storageStats.photoBytes)}</span>
                      <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#0D9488]" />Voice {formatFileSize(storageStats.audioBytes)}</span>
                      <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#6366F1]" />Files {formatFileSize(storageStats.fileBytes)}</span>
                      <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#94A3B8]" />Text {formatFileSize(storageStats.textBytes)}</span>
                    </div>
                  </div>

                  <SettingRow
                    title="Chat backup snapshot"
                    description={prefs.lastBackupAt ? `Last exported ${formatListTime(prefs.lastBackupAt)}` : 'Download a portable JSON copy of chats and settings.'}
                  >
                    <div className="flex items-center gap-2">
                      <button onClick={handleExportBackup} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#111111] hover:bg-[#262626] text-white text-[12px] font-medium cursor-pointer">
                        <Download className="h-3.5 w-3.5" /> Back up
                      </button>
                      <button onClick={() => restoreInputRef.current?.click()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#EDEDED] hover:bg-[#F3F4F6] text-[#111111] text-[12px] font-medium cursor-pointer">
                        <Upload className="h-3.5 w-3.5" /> Restore
                      </button>
                      <input ref={restoreInputRef} type="file" accept="application/json,.json" onChange={handleRestoreBackup} className="hidden" />
                    </div>
                  </SettingRow>

                  <SettingRow title="Auto-backup schedule" description="Reminder cadence for local snapshot exports.">
                    <select value={prefs.autoBackupFreq} onChange={(e) => prefs.updatePref('autoBackupFreq', e.target.value as BackupFrequency)} className={selectCls}>
                      <option value="off">Off</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </SettingRow>

                  <SettingRow title="Include media in backups" description="Bundle attachment metadata in exported JSON.">
                    <Toggle checked={prefs.backupIncludeMedia} onChange={(v) => prefs.updatePref('backupIncludeMedia', v)} label="Include media" />
                  </SettingRow>

                  <div className="pt-4 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF]">Media auto-download</div>
                  <SettingRow title="Photos"><Toggle checked={prefs.autoDownloadPhotos} onChange={(v) => prefs.updatePref('autoDownloadPhotos', v)} label="Auto-download photos" /></SettingRow>
                  <SettingRow title="Voice notes & audio"><Toggle checked={prefs.autoDownloadAudio} onChange={(v) => prefs.updatePref('autoDownloadAudio', v)} label="Auto-download audio" /></SettingRow>
                  <SettingRow title="Documents"><Toggle checked={prefs.autoDownloadDocs} onChange={(v) => prefs.updatePref('autoDownloadDocs', v)} label="Auto-download documents" /></SettingRow>
                  <SettingRow title="Videos"><Toggle checked={prefs.autoDownloadVideo} onChange={(v) => prefs.updatePref('autoDownloadVideo', v)} label="Auto-download videos" /></SettingRow>

                  <SettingRow title="Reset local preferences & cache" description="Does not delete any messages stored in Cloud SQL.">
                    <button onClick={handleClearCache} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#EDEDED] hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-[12px] font-medium text-[#475569] cursor-pointer">
                      <Trash2 className="h-3.5 w-3.5" /> Clear cache
                    </button>
                  </SettingRow>
                </div>
              )}

              {tab === 'devices' && (
                <div>
                  <SectionHeading title="Voice, Video & Devices" description="Configure call hardware, audio cleanup, and active sessions." />

                  <SettingRow title="Microphone">
                    <select value={prefs.selectedMicId} onChange={(e) => prefs.updatePref('selectedMicId', e.target.value)} className={`${selectCls} max-w-[220px]`}>
                      <option value="default">System default</option>
                      {mics.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                    </select>
                  </SettingRow>

                  <SettingRow title="Camera">
                    <select value={prefs.selectedCameraId} onChange={(e) => prefs.updatePref('selectedCameraId', e.target.value)} className={`${selectCls} max-w-[220px]`}>
                      <option value="default">System default</option>
                      {cams.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                  </SettingRow>

                  <SettingRow title="Noise suppression" description="Filter background hum during calls."><Toggle checked={prefs.noiseSuppression} onChange={(v) => prefs.updatePref('noiseSuppression', v)} label="Noise suppression" /></SettingRow>
                  <SettingRow title="Echo cancellation" description="Prevent feedback without headphones."><Toggle checked={prefs.echoCancellation} onChange={(v) => prefs.updatePref('echoCancellation', v)} label="Echo cancellation" /></SettingRow>
                  <SettingRow title="HD video calls" description="Prefer 720p+ video when available."><Toggle checked={prefs.hdVideo} onChange={(v) => prefs.updatePref('hdVideo', v)} label="HD video" /></SettingRow>
                  <SettingRow title="Mute microphone on join" description="Always join calls muted."><Toggle checked={prefs.muteOnJoin} onChange={(v) => prefs.updatePref('muteOnJoin', v)} label="Mute on join" /></SettingRow>

                  <div className="pt-5">
                    <div className="text-[12px] font-medium text-[#6B7280] mb-2">Linked devices</div>
                    <div className="rounded-xl border border-[#EDEDED] px-3.5 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-xl bg-[#F3F4F6] flex items-center justify-center"><Laptop className="h-4 w-4 text-[#475569]" /></div>
                        <div>
                          <div className="text-[12.5px] font-medium text-[#111111]">This browser session</div>
                          <div className="text-[11px] text-[#6B7280]">Active now · Socket.IO connected</div>
                        </div>
                      </div>
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    </div>
                  </div>
                </div>
              )}

              {tab === 'shortcuts' && (
                <div>
                  <SectionHeading title="Keyboard Shortcuts" description="Navigate conversations quickly from your keyboard." />
                  <div className="divide-y divide-[#EDEDED] pt-1">
                    {[
                      { label: 'Open Settings', keys: 'Ctrl / ⌘ + ,' },
                      { label: 'Discover @handles', keys: 'Ctrl / ⌘ + K' },
                      { label: 'Open command menu', keys: '/' },
                      { label: 'Create poll', keys: '/poll' },
                      { label: 'Record voice note', keys: '/voice' },
                      { label: 'Attach file', keys: '/file' },
                      { label: 'Send message', keys: prefs.enterToSend ? 'Enter' : 'Ctrl / ⌘ + Enter' },
                      { label: 'Close dialog', keys: 'Esc' },
                    ].map((row) => (
                      <div key={row.label} className="py-3 flex items-center justify-between gap-4 text-[13px]">
                        <span className="text-[#111111]">{row.label}</span>
                        <kbd className="px-2.5 py-0.5 rounded-lg border border-[#EDEDED] bg-[#F8F8F8] font-mono text-[11px] text-[#475569]">{row.keys}</kbd>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'language' && (
                <div>
                  <SectionHeading title="Language & Access" description="Regional formats, motion comfort, and readability." />

                  <SettingRow title="App language" description="Preferred locale for dates and menus.">
                    <select value={prefs.language} onChange={(e) => prefs.updatePref('language', e.target.value as AppLanguage)} className={selectCls}>
                      <option value="en-US">English (US)</option>
                      <option value="en-GB">English (UK)</option>
                      <option value="hi">हिन्दी (Hindi)</option>
                      <option value="es">Español</option>
                      <option value="fr">Français</option>
                      <option value="ja">日本語</option>
                      <option value="de">Deutsch</option>
                    </select>
                  </SettingRow>

                  <SettingRow title="Reduced motion" description="Minimize animations and transitions."><Toggle checked={prefs.reducedMotion} onChange={(v) => prefs.updatePref('reducedMotion', v)} label="Reduced motion" /></SettingRow>
                  <SettingRow title="Stronger divider lines" description="Increase border contrast for easier scanning."><Toggle checked={prefs.highContrastBorders} onChange={(v) => prefs.updatePref('highContrastBorders', v)} label="Stronger dividers" /></SettingRow>
                  <SettingRow title="Link previews" description="Highlight clickable links shared inside messages."><Toggle checked={prefs.linkPreviews} onChange={(v) => prefs.updatePref('linkPreviews', v)} label="Link previews" /></SettingRow>
                  <SettingRow title="Screen reader alerts" description="Announce live messages politely."><Toggle checked={prefs.screenReaderAlerts} onChange={(v) => prefs.updatePref('screenReaderAlerts', v)} label="Screen reader alerts" /></SettingRow>

                  <div className="pt-6 mt-2 border-t border-[#EDEDED] flex items-center justify-between text-[12px] text-[#6B7280]">
                    <div className="flex items-center gap-2"><MessageSquare className="h-3.5 w-3.5" /><span>Atline v2.0</span></div>
                    <button onClick={() => { prefs.resetPreferences(); showToast('All local preferences restored to defaults', 'info'); }} className="inline-flex items-center gap-1 hover:text-[#111111] cursor-pointer">
                      <RotateCcw className="h-3 w-3" /> Restore defaults
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
