import { useRef, useState } from 'react';
import {
  Archive,
  BadgeCheck,
  Bell,
  BellOff,
  ChevronRight,
  EyeOff,
  ImagePlus,
  Phone,
  Pin,
  RotateCcw,
  User,
  Video,
  X,
} from 'lucide-react';
import { useChatStore } from '../store/useChatStore.ts';
import {
  WALLPAPER_PRESETS,
  resizeImageToWallpaperDataUrl,
  usePreferencesStore,
  type WallpaperId,
} from '../store/usePreferencesStore.ts';
import type {
  ChatReadReceiptMode,
  ConversationParticipantDTO,
  ConversationSummaryDTO,
  ThemeColorKey,
} from '../shared/types.ts';
import { BUBBLE_THEMES, QUICK_EMOJIS } from '../lib/theme.ts';
import { Avatar } from './Avatar.tsx';

interface ChatSettingsPanelProps {
  conv: ConversationSummaryDTO;
  peerParticipant: ConversationParticipantDTO | null;
  peerHandle: string;
  isBusinessConv: boolean;
  onClose: () => void;
  onOpenFullProfile: () => void;
}

const THEME_KEYS: ThemeColorKey[] = ['emerald', 'indigo', 'ocean', 'amber', 'rose'];

export function ChatSettingsPanel({
  conv,
  peerParticipant,
  peerHandle,
  isBusinessConv,
  onClose,
  onOpenFullProfile,
}: ChatSettingsPanelProps) {
  const me = useChatStore((s) => s.me);
  const toggleMuteConversation = useChatStore((s) => s.toggleMuteConversation);
  const togglePinConversation = useChatStore((s) => s.togglePinConversation);
  const toggleArchiveConversation = useChatStore((s) => s.toggleArchiveConversation);
  const setChatReadReceiptMode = useChatStore((s) => s.setChatReadReceiptMode);
  const updateAppearance = useChatStore((s) => s.updateAppearance);
  const startCall = useChatStore((s) => s.startCall);
  const showToast = useChatStore((s) => s.showToast);

  const globalWallpaperId = usePreferencesStore((s) => s.wallpaperId);
  const chatWallpapers = usePreferencesStore((s) => s.chatWallpapers);
  const setChatWallpaper = usePreferencesStore((s) => s.setChatWallpaper);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = useState(false);

  const convWallpaper = chatWallpapers[conv.id];
  const activePreset: WallpaperId = convWallpaper?.presetId ?? globalWallpaperId;
  const customImageUrl = convWallpaper?.customImageUrl ?? null;
  const wallpaperOpacity = convWallpaper?.opacity ?? 0.35;

  const handleGalleryImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const dataUrl = await resizeImageToWallpaperDataUrl(file);
      setChatWallpaper(conv.id, {
        customImageUrl: dataUrl,
        opacity: convWallpaper?.opacity ?? 0.35,
      });
      showToast('Chat wallpaper updated from gallery', 'success');
    } catch (err) {
      showToast((err as Error).message || 'Could not import wallpaper.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const receiptsOff =
    conv.myEffectiveReadReceiptMode === 'OFF_FOR_ALL' ||
    conv.myEffectiveReadReceiptMode === 'MUTUAL_OFF';

  return (
    <aside
      aria-label="Chat details and settings"
      className="w-full sm:w-[320px] xl:w-[340px] shrink-0 h-full bg-white border-l border-[#EDEDED] flex flex-col animate-panel-slide absolute inset-0 sm:static z-30"
    >
      {/* Panel Header */}
      <div className="h-[58px] shrink-0 px-4 border-b border-[#EDEDED] flex items-center justify-between">
        <span className="font-display font-semibold text-[14px] text-[#111111]">
          Chat settings
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat settings"
          className="h-8 w-8 rounded-full hover:bg-[#F3F4F6] text-[#6B7280] flex items-center justify-center cursor-pointer transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto thin-scroll divide-y divide-[#F0F0F0]">
        {/* Clickable Profile Card — clicking again redirects to full Instagram-style Profile Page */}
        <div className="p-4">
          <button
            type="button"
            onClick={() => {
              if (peerParticipant) onOpenFullProfile();
            }}
            disabled={!peerParticipant}
            className={`w-full flex items-center gap-3 p-3 rounded-xl border border-[#EDEDED] bg-[#FAFAFA] text-left transition-colors ${
              peerParticipant ? 'hover:bg-[#F3F4F6] cursor-pointer group' : 'cursor-default'
            }`}
          >
            <Avatar
              name={conv.name}
              color={conv.avatarColor}
              src={conv.avatarUrl}
              userId={peerParticipant?.userId}
              size="md"
              isGroup={conv.type !== 'direct'}
              status={conv.onlineCount > 0 ? 'online' : 'offline'}
              showPresence={conv.onlineCount > 0}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <span className="font-display font-semibold text-[14px] text-[#111111] truncate">
                  {conv.name}
                </span>
                {isBusinessConv && <BadgeCheck className="h-3.5 w-3.5 text-[#3B82F6] shrink-0" />}
              </div>
              <div className="text-[12px] font-mono text-[#6B7280] truncate">
                @{peerHandle}
              </div>
              {peerParticipant && (
                <div className="text-[11.5px] text-[#2563EB] font-medium mt-0.5">
                  View profile page
                </div>
              )}
            </div>
            {peerParticipant && (
              <ChevronRight className="h-4 w-4 text-[#9CA3AF] group-hover:text-[#111111] shrink-0 transition-transform group-hover:translate-x-0.5" />
            )}
          </button>

          {/* Quick action buttons */}
          <div className="grid grid-cols-4 gap-2 mt-3">
            {peerParticipant && (
              <button
                type="button"
                onClick={onOpenFullProfile}
                className="py-2 rounded-xl hover:bg-[#F5F5F5] text-[#111111] flex flex-col items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
              >
                <span className="h-9 w-9 rounded-full bg-[#F3F4F6] flex items-center justify-center">
                  <User className="h-4 w-4" />
                </span>
                <span>Profile</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void toggleMuteConversation(conv.id, !conv.muted)}
              className="py-2 rounded-xl hover:bg-[#F5F5F5] text-[#111111] flex flex-col items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
            >
              <span className="h-9 w-9 rounded-full bg-[#F3F4F6] flex items-center justify-center">
                {conv.muted ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
              </span>
              <span>{conv.muted ? 'Unmute' : 'Mute'}</span>
            </button>
            <button
              type="button"
              onClick={() => void startCall(conv.id, 'voice')}
              className="py-2 rounded-xl hover:bg-[#F5F5F5] text-[#111111] flex flex-col items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
            >
              <span className="h-9 w-9 rounded-full bg-[#F3F4F6] flex items-center justify-center">
                <Phone className="h-4 w-4" />
              </span>
              <span>Call</span>
            </button>
            <button
              type="button"
              onClick={() => void startCall(conv.id, 'video')}
              className="py-2 rounded-xl hover:bg-[#F5F5F5] text-[#111111] flex flex-col items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
            >
              <span className="h-9 w-9 rounded-full bg-[#F3F4F6] flex items-center justify-center">
                <Video className="h-4 w-4" />
              </span>
              <span>Video</span>
            </button>
          </div>
        </div>

        {/* Theme Color & Quick Emoji */}
        <div className="p-4 space-y-4">
          <div>
            <div className="text-[12px] font-semibold text-[#111111] mb-2">
              Chat color theme
            </div>
            <div className="flex items-center gap-2.5">
              {THEME_KEYS.map((key) => {
                const token = BUBBLE_THEMES[key];
                const selected = conv.themeColor === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => void updateAppearance(conv.id, { themeColor: key })}
                    title={token.label}
                    aria-label={`${token.label} theme`}
                    className={`h-8 w-8 rounded-full cursor-pointer transition-transform ${
                      selected ? 'ring-2 ring-offset-2 ring-[#111111] scale-105' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: token.swatch }}
                  />
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-[12px] font-semibold text-[#111111] mb-2">
              Quick reaction emoji
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_EMOJIS.slice(0, 8).map((em) => {
                const selected = conv.quickEmoji === em;
                return (
                  <button
                    key={em}
                    type="button"
                    onClick={() => void updateAppearance(conv.id, { quickEmoji: em })}
                    className={`h-8 w-8 rounded-lg text-[16px] flex items-center justify-center cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#111111]/10 ring-1 ring-[#111111]'
                        : 'hover:bg-[#F3F4F6]'
                    }`}
                  >
                    {em}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Chat Wallpaper + Import from Gallery */}
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-[#111111]">
              Wallpaper
            </span>
            {(convWallpaper?.customImageUrl || convWallpaper?.presetId) && (
              <button
                type="button"
                onClick={() => {
                  setChatWallpaper(conv.id, null);
                  showToast('Wallpaper reset to default', 'info');
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B7280] hover:text-[#111111] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>

          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleGalleryImport(e)}
            className="hidden"
          />

          <button
            type="button"
            disabled={importing}
            onClick={() => galleryInputRef.current?.click()}
            className="w-full h-10 px-3 rounded-xl border border-[#E5E7EB] hover:bg-[#F5F5F5] text-[12.5px] font-medium text-[#111111] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
          >
            <ImagePlus className="h-4 w-4 text-[#4B5563]" />
            <span>{importing ? 'Importing photo…' : 'Import from gallery'}</span>
          </button>

          {customImageUrl && (
            <div className="space-y-2 pt-1">
              <div className="relative h-20 rounded-xl overflow-hidden border border-[#EAEAEA]">
                <img
                  src={customImageUrl}
                  alt="Selected chat wallpaper"
                  className="w-full h-full object-cover"
                  style={{ opacity: wallpaperOpacity }}
                />
                <button
                  type="button"
                  onClick={() => setChatWallpaper(conv.id, { customImageUrl: null })}
                  className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer"
                  aria-label="Remove custom wallpaper"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
              <label className="block">
                <div className="flex justify-between text-[11px] text-[#6B7280] mb-1">
                  <span>Photo visibility</span>
                  <span className="font-mono tabular-nums">{Math.round(wallpaperOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={0.9}
                  step={0.05}
                  value={wallpaperOpacity}
                  onChange={(e) =>
                    setChatWallpaper(conv.id, { opacity: Number(e.target.value) })
                  }
                  className="w-full accent-[#111111] cursor-pointer"
                />
              </label>
            </div>
          )}

          <div className="grid grid-cols-4 gap-2 pt-1">
            {WALLPAPER_PRESETS.map((wp) => {
              const selected = !customImageUrl && activePreset === wp.id;
              return (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() =>
                    setChatWallpaper(conv.id, { presetId: wp.id, customImageUrl: null })
                  }
                  title={wp.label}
                  className={`flex flex-col items-center gap-1 cursor-pointer group`}
                >
                  <span
                    className={`w-full h-10 rounded-lg border transition-colors ${
                      selected
                        ? 'border-[#111111] ring-1 ring-[#111111]'
                        : 'border-[#E5E7EB] group-hover:border-[#9CA3AF]'
                    }`}
                    style={{ backgroundColor: wp.swatchBg }}
                  />
                  <span className="text-[10px] text-[#6B7280] truncate w-full text-center">
                    {wp.label.split(' ')[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Privacy & Support */}
        <div className="p-4 space-y-2.5">
          <div className="text-[12px] font-semibold text-[#111111]">
            Privacy &amp; chat controls
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[12px] text-[#374151]">
              <span className="inline-flex items-center gap-1.5">
                <EyeOff className="h-3.5 w-3.5 text-[#6B7280]" />
                Read receipts
              </span>
              <span className="text-[11px] text-[#9CA3AF]">
                {receiptsOff ? 'Off' : 'On'}
              </span>
            </div>
            <select
              aria-label="Read receipts for this chat"
              value={conv.myReadReceiptMode}
              onChange={(e) =>
                void setChatReadReceiptMode(
                  conv.id,
                  e.target.value as ChatReadReceiptMode,
                )
              }
              className="w-full h-9 px-2.5 rounded-lg bg-[#F5F5F5] border border-[#EAEAEA] text-[12px] text-[#111111] focus:outline-none cursor-pointer"
            >
              <option value="INHERIT">
                Use global default ({me?.defaultReadReceiptMode === 'OFF' ? 'Off' : 'On'})
              </option>
              <option value="ON_FOR_ALL">On for this chat</option>
              <option value="OFF_FOR_ALL">Off for this chat</option>
              <option value="MUTUAL_OFF">Mutual Off (hide ticks &amp; typing)</option>
            </select>
            <p className="text-[11px] text-[#9CA3AF] leading-snug">
              When receipts are off, both read ticks and typing bubbles are suppressed on the server.
            </p>
          </div>

          <div className="pt-2 space-y-1">
            <button
              type="button"
              onClick={() => void togglePinConversation(conv.id, !conv.pinned)}
              className="w-full h-9 px-2.5 rounded-lg hover:bg-[#F5F5F5] text-[12.5px] text-[#111111] flex items-center justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Pin className="h-3.5 w-3.5 text-[#6B7280]" />
                {conv.pinned ? 'Unpin conversation' : 'Pin conversation'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void toggleArchiveConversation(conv.id, !conv.archived)}
              className="w-full h-9 px-2.5 rounded-lg hover:bg-[#F5F5F5] text-[12.5px] text-[#111111] flex items-center justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Archive className="h-3.5 w-3.5 text-[#6B7280]" />
                {conv.archived ? 'Restore from archive' : 'Archive conversation'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
