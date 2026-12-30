import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  BadgeCheck,
  BarChart3,
  BellOff,
  Bookmark,
  ChevronUp,
  CornerUpLeft,
  EyeOff,
  FileText,
  Maximize2,
  Menu,
  Mic,
  MoreHorizontal,
  Paperclip,
  Pause,
  Pencil,
  Phone,
  Pin,
  Play,
  RotateCcw,
  Send,
  Smile,
  Square,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { useChatStore } from '../store/useChatStore.ts';
import { getWallpaperClass, usePreferencesStore } from '../store/usePreferencesStore.ts';
import type { ChatReadReceiptMode, MessageDTO } from '../shared/types.ts';
import {
  BUBBLE_THEMES,
  QUICK_EMOJIS,
  formatDateDivider,
  formatDuration,
  formatFileSize,
  formatTimeShort,
  getDateKey,
} from '../lib/theme.ts';
import { BUSINESS_ACCOUNTS, toHandle } from '../lib/handles.ts';
import { isStickerMessage } from '../lib/stickers.ts';
import { Avatar } from './Avatar.tsx';
import { TickIcon } from './TickIcon.tsx';
import { PollCard } from './PollCard.tsx';
import { StickerEmojiPicker } from './StickerEmojiPicker.tsx';
import { ChatSettingsPanel } from './ChatSettingsPanel.tsx';
import { isSafeHttpUrl } from '../shared/types.ts';

function renderSafeMessageText(text: string, blueBubble: boolean) {
  const parts = text.split(/(https?:\/\/[^\s<>"{}|\\^`[\]]+)/gi);
  return parts.map((part, i) => {
    if (isSafeHttpUrl(part)) {
      return (
        <a
          key={i}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className={`underline underline-offset-2 break-all ${
            blueBubble ? 'text-white decoration-white/60' : 'text-[#3B82F6]'
          }`}
        >
          {part}
        </a>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function VoiceNoteRow({
  url,
  durationMs,
}: {
  url: string;
  durationMs: number | null;
}) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const simRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const totalSec = Math.max(1, Math.round((durationMs ?? 15000) / 1000));

  useEffect(() => {
    return () => {
      if (simRef.current) clearInterval(simRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const togglePlay = () => {
    const isRealAudio = url.startsWith('data:audio/') || url.startsWith('blob:');
    if (isRealAudio) {
      if (!audioRef.current) {
        audioRef.current = new Audio(url);
        audioRef.current.playbackRate = speed;
        audioRef.current.ontimeupdate = () => {
          if (audioRef.current && audioRef.current.duration) {
            setProgress(audioRef.current.currentTime / audioRef.current.duration);
          }
        };
        audioRef.current.onended = () => {
          setPlaying(false);
          setProgress(0);
        };
      }
      if (playing) {
        audioRef.current.pause();
        setPlaying(false);
      } else {
        audioRef.current.playbackRate = speed;
        void audioRef.current.play();
        setPlaying(true);
      }
      return;
    }

    if (playing) {
      if (simRef.current) clearInterval(simRef.current);
      setPlaying(false);
    } else {
      setPlaying(true);
      simRef.current = setInterval(() => {
        setProgress((p) => {
          if (p >= 1) {
            if (simRef.current) clearInterval(simRef.current);
            setPlaying(false);
            return 0;
          }
          return p + 0.05 * speed;
        });
      }, Math.max(120, totalSec * 50));
    }
  };

  const cycleSpeed = () => {
    const next: 1 | 1.5 | 2 = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const bars = [24, 52, 88, 38, 66, 98, 44, 72, 92, 54, 34, 76, 86, 48, 64, 32, 56, 28, 42, 68, 30];

  return (
    <div className="flex items-center gap-2.5 min-w-[200px]">
      <button
        onClick={togglePlay}
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        className="h-7 w-7 rounded-full bg-[#111111] text-white flex items-center justify-center shrink-0 cursor-pointer"
      >
        {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3 ml-0.5" />}
      </button>
      <div className="flex items-center gap-[2px] flex-1 h-6">
        {bars.map((h, i) => (
          <span
            key={i}
            className={`w-[2px] rounded-full transition-colors ${
              i / bars.length <= progress ? 'bg-[#111111]' : 'bg-[#D1D5DB]'
            }`}
            style={{ height: `${Math.max(20, h)}%` }}
          />
        ))}
      </div>
      <button
        onClick={cycleSpeed}
        className="text-[10.5px] font-mono font-medium text-[#6B7280] hover:text-[#111111] shrink-0 cursor-pointer"
      >
        {speed}x
      </button>
    </div>
  );
}

interface ChatPaneProps {
  docked?: boolean;
}

export function ChatPane({ docked = false }: ChatPaneProps) {
  const me = useChatStore((s) => s.me);
  const conversations = useChatStore((s) => s.conversations);
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const messagesByConv = useChatStore((s) => s.messagesByConv);
  const typingByConv = useChatStore((s) => s.typingByConv);
  const sendMessage = useChatStore((s) => s.sendMessage);
  const retryMessage = useChatStore((s) => s.retryMessage);
  const editMessage = useChatStore((s) => s.editMessage);
  const deleteMessage = useChatStore((s) => s.deleteMessage);
  const toggleBookmark = useChatStore((s) => s.toggleBookmark);
  const toggleReaction = useChatStore((s) => s.toggleReaction);
  const votePoll = useChatStore((s) => s.votePoll);
  const loadOlderMessages = useChatStore((s) => s.loadOlderMessages);
  const replyingTo = useChatStore((s) => s.replyingTo);
  const setReplyingTo = useChatStore((s) => s.setReplyingTo);
  const setPollModalOpen = useChatStore((s) => s.setPollModalOpen);
  const setLightboxMedia = useChatStore((s) => s.setLightboxMedia);
  const setChatDrawerOpen = useChatStore((s) => s.setChatDrawerOpen);
  const setMobileNavOpen = useChatStore((s) => s.setMobileNavOpen);
  const setRailTab = useChatStore((s) => s.setRailTab);
  const setChatReadReceiptMode = useChatStore((s) => s.setChatReadReceiptMode);
  const togglePinConversation = useChatStore((s) => s.togglePinConversation);
  const toggleMuteConversation = useChatStore((s) => s.toggleMuteConversation);
  const toggleArchiveConversation = useChatStore((s) => s.toggleArchiveConversation);
  const startCall = useChatStore((s) => s.startCall);
  const emitTyping = useChatStore((s) => s.emitTyping);
  const showToast = useChatStore((s) => s.showToast);
  const stickers = useChatStore((s) => s.stickers);
  const saveSticker = useChatStore((s) => s.saveSticker);
  const deleteSticker = useChatStore((s) => s.deleteSticker);
  const setViewingProfileUserId = useChatStore((s) => s.setViewingProfileUserId);

  const wallpaperId = usePreferencesStore((s) => s.wallpaperId);
  const chatWallpapers = usePreferencesStore((s) => s.chatWallpapers);
  const fontSize = usePreferencesStore((s) => s.fontSize);
  const enterToSend = usePreferencesStore((s) => s.enterToSend);
  const spellCheck = usePreferencesStore((s) => s.spellCheck);

  const [draft, setDraft] = useState('');
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [emojiMenuFor, setEmojiMenuFor] = useState<string | null>(null);
  const [composerEmojiOpen, setComposerEmojiOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatSettingsOpen, setChatSettingsOpen] = useState(false);

  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const createdObjectUrlsRef = useRef<string[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const conv = conversations.find((c) => c.id === activeConversationId) ?? null;
  const page = activeConversationId ? messagesByConv[activeConversationId] : undefined;
  const visibleMessages = useMemo(() => page?.items ?? [], [page?.items]);
  const typingUsers = activeConversationId ? typingByConv[activeConversationId] ?? [] : [];

  const peerParticipant =
    conv && conv.type === 'direct'
      ? conv.participants.find((p) => p.userId !== me?.id) ?? null
      : null;
  const peerHandle = peerParticipant?.handle || (conv ? toHandle(conv.name) : '');

  const isBusinessConv = conv
    ? BUSINESS_ACCOUNTS.some(
        (b) => b.displayName.toLowerCase() === conv.name.toLowerCase(),
      )
    : false;

  const msgTextSizeCls =
    fontSize === 'small'
      ? 'text-[12.5px] leading-[1.45]'
      : fontSize === 'large'
        ? 'text-[15px] leading-[1.55]'
        : 'text-[13px] leading-[1.5]';

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (typingStopRef.current) clearTimeout(typingStopRef.current);
      createdObjectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      createdObjectUrlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    setChatSettingsOpen(false);
    setComposerEmojiOpen(false);
    setMenuOpen(false);
  }, [activeConversationId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeConversationId, page?.items.length, typingUsers.length]);

  const handleSend = async () => {
    if (!conv) return;
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    emitTyping(conv.id, false);
    await sendMessage(conv.id, { content: text, type: 'text' });
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (!conv) return;
    emitTyping(conv.id, val.trim().length > 0);
    if (typingStopRef.current) clearTimeout(typingStopRef.current);
    typingStopRef.current = setTimeout(() => {
      emitTyping(conv.id, false);
    }, 2200);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !conv) return;
    if (file.size > 6 * 1024 * 1024) {
      showToast('File must be smaller than 6 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      const isImg = file.type.startsWith('image/');
      void sendMessage(conv.id, {
        content: file.name,
        type: isImg ? 'image' : 'file',
        attachments: [
          {
            url: dataUrl,
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            size: file.size,
          },
        ],
      });
    };
    reader.readAsDataURL(file);
  };

  const startVoiceRecording = async () => {
    if (!conv) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      await sendMessage(conv.id, {
        content: 'Voice note',
        type: 'voice',
        attachments: [
          {
            url: 'voice://quick-update',
            fileName: `voice-note-${Date.now()}.webm`,
            mimeType: 'audio/webm',
            size: 42000,
            durationMs: 12000,
          },
        ],
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const tempUrl = URL.createObjectURL(blob);
        createdObjectUrlsRef.current.push(tempUrl);
        const durationMs = Math.max(1000, recordSec * 1000);
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          URL.revokeObjectURL(tempUrl);
          if (dataUrl && conv) {
            void sendMessage(conv.id, {
              content: 'Voice note',
              type: 'voice',
              attachments: [
                {
                  url: dataUrl,
                  fileName: `voice-${Date.now()}.webm`,
                  mimeType: 'audio/webm',
                  size: blob.size,
                  durationMs,
                },
              ],
            });
          }
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecordSec(0);
      setRecording(true);
      recordTimerRef.current = setInterval(() => setRecordSec((s) => s + 1), 1000);
    } catch {
      showToast('Microphone unavailable — sending simulated voice note.', 'info');
      await sendMessage(conv.id, {
        content: 'Voice note',
        type: 'voice',
        attachments: [
          {
            url: 'voice://quick-update',
            fileName: `voice-note-${Date.now()}.webm`,
            mimeType: 'audio/webm',
            size: 42000,
            durationMs: 12000,
          },
        ],
      });
    }
  };

  const stopVoiceRecording = (send: boolean) => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const rec = recorderRef.current;
    if (rec) {
      if (!send) {
        rec.onstop = () => {
          rec.stream.getTracks().forEach((t) => t.stop());
        };
      }
      if (rec.state !== 'inactive') rec.stop();
      recorderRef.current = null;
    }
    setRecording(false);
    setRecordSec(0);
  };

  if (!conv) {
    return (
      <section
        className={`${
          docked ? 'hidden lg:flex w-[380px] xl:w-[410px] border-l border-[#EDEDED]' : 'flex-1 flex'
        } bg-white items-center justify-center p-8`}
      >
        <div className="text-center max-w-xs space-y-2.5">
          <div className="h-11 w-11 rounded-full bg-[#F5F5F5] text-[#6B7280] flex items-center justify-center mx-auto">
            <EyeOff className="h-5 w-5" />
          </div>
          <h2 className="font-display font-semibold text-[15px] text-[#111111]">
            No conversation open
          </h2>
          <p className="text-[12.5px] text-[#6B7280] leading-relaxed">
            Chats stay closed on startup for your privacy. Pick a conversation from the sidebar or search an @handle to start chatting.
          </p>
        </div>
      </section>
    );
  }

  const activeTheme = BUBBLE_THEMES[conv.themeColor] ?? BUBBLE_THEMES.emerald;
  const convWallpaper = chatWallpapers[conv.id];
  const effectiveWallpaperId = convWallpaper?.presetId ?? wallpaperId;
  const customWallpaperUrl = convWallpaper?.customImageUrl ?? null;
  const customWallpaperOpacity = convWallpaper?.opacity ?? 0.35;

  return (
    <div
      className={`${
        docked
          ? chatSettingsOpen
            ? 'hidden lg:flex w-[700px] xl:w-[760px] shrink-0 border-l border-[#EDEDED]'
            : 'hidden lg:flex w-[385px] xl:w-[420px] shrink-0 border-l border-[#EDEDED]'
          : 'flex-1 min-w-0 flex'
      } h-full relative overflow-hidden bg-white transition-[width] duration-200`}
    >
    <section className="flex-1 min-w-0 flex bg-white flex-col h-full relative transition-transform duration-200">
      {/* Clean CHATTRI Header */}
      <header className="h-[58px] shrink-0 px-4 border-b border-[#EDEDED] flex items-center justify-between gap-2 relative z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          {!docked && (
            <button
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="md:hidden h-8 w-8 rounded-full hover:bg-[#F3F4F6] text-[#111111] flex items-center justify-center cursor-pointer shrink-0"
            >
              <Menu className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setChatSettingsOpen((v) => !v)}
            title={
              chatSettingsOpen
                ? 'Close chat settings'
                : 'Open chat settings & profile'
            }
            className={`flex items-center gap-2.5 min-w-0 text-left rounded-xl pr-2.5 py-0.5 transition-colors cursor-pointer ${
              chatSettingsOpen ? 'bg-[#F3F4F6]' : 'hover:bg-[#F5F5F5]'
            }`}
          >
            <Avatar
              name={conv.name}
              color={conv.avatarColor}
              src={conv.avatarUrl}
              userId={peerParticipant?.userId}
              size="sm"
              isGroup={conv.type !== 'direct'}
              status={conv.onlineCount > 0 ? 'online' : 'offline'}
              showPresence={conv.onlineCount > 0}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="font-display font-semibold text-[14px] text-[#111111] truncate">
                  {conv.name}
                </span>
                {isBusinessConv && <BadgeCheck className="h-3.5 w-3.5 text-[#3B82F6] shrink-0" />}
                {conv.receiptsSuppressedInList && (
                  <EyeOff
                    className="h-3 w-3 text-[#9CA3AF] shrink-0"
                    aria-label="Read receipts are private in this chat"
                  />
                )}
              </div>
              <div className="text-[11px] text-[#9CA3AF] font-mono truncate">
                @{peerHandle}
                {chatSettingsOpen ? ' · Settings open' : ' · Chat info'}
              </div>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-0.5 shrink-0" ref={menuRef}>
          {!docked && (
            <>
              <button
                onClick={() => void startCall(conv.id, 'voice')}
                title="Voice call"
                className="h-8 w-8 rounded-full hover:bg-[#F3F4F6] text-[#6B7280] flex items-center justify-center cursor-pointer"
              >
                <Phone className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => void startCall(conv.id, 'video')}
                title="Video call"
                className="h-8 w-8 rounded-full hover:bg-[#F3F4F6] text-[#6B7280] flex items-center justify-center cursor-pointer"
              >
                <Video className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          <button
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Chat options"
            className="h-8 w-8 rounded-full hover:bg-[#F3F4F6] text-[#6B7280] flex items-center justify-center cursor-pointer"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {docked && (
            <button
              onClick={() => setChatDrawerOpen(false)}
              aria-label="Close chat drawer"
              className="h-8 w-8 rounded-full hover:bg-[#F3F4F6] text-[#6B7280] flex items-center justify-center cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {menuOpen && (
            <div className="absolute right-4 top-12 w-56 bg-white rounded-2xl border border-[#EAEAEA] shadow-[0_12px_30px_rgba(17,17,17,0.1)] p-2 z-50 space-y-1">
              {docked && (
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    setRailTab('chats');
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] text-[#374151] hover:bg-[#F3F4F6] cursor-pointer"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  Expand chat
                </button>
              )}
              <button
                onClick={() => {
                  void togglePinConversation(conv.id, !conv.pinned);
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] text-[#374151] hover:bg-[#F3F4F6] cursor-pointer"
              >
                <Pin className="h-3.5 w-3.5" />
                {conv.pinned ? 'Unpin chat' : 'Pin chat'}
              </button>
              <button
                onClick={() => {
                  void toggleMuteConversation(conv.id, !conv.muted);
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] text-[#374151] hover:bg-[#F3F4F6] cursor-pointer"
              >
                <BellOff className="h-3.5 w-3.5" />
                {conv.muted ? 'Unmute' : 'Mute'}
              </button>
              <button
                onClick={() => {
                  void toggleArchiveConversation(conv.id, !conv.archived);
                  setMenuOpen(false);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] text-[#374151] hover:bg-[#F3F4F6] cursor-pointer"
              >
                <Archive className="h-3.5 w-3.5" />
                {conv.archived ? 'Restore' : 'Archive'}
              </button>

              {/* Quietly tucked per-chat Read Receipts */}
              <div className="pt-1.5 mt-1 border-t border-[#F3F4F6] px-2.5 pb-1">
                <div className="text-[10.5px] text-[#9CA3AF] mb-1">
                  Read receipts (this chat)
                </div>
                <select
                  aria-label="Local Read Receipt Mode"
                  value={conv.myReadReceiptMode}
                  onChange={(e) =>
                    void setChatReadReceiptMode(
                      conv.id,
                      e.target.value as ChatReadReceiptMode,
                    )
                  }
                  className="w-full h-7 px-2 rounded-lg bg-[#F5F5F5] text-[11.5px] text-[#111111] focus:outline-none cursor-pointer"
                >
                  <option value="INHERIT">Default ({me?.defaultReadReceiptMode === 'OFF' ? 'Off' : 'On'})</option>
                  <option value="ON_FOR_ALL">On for all</option>
                  <option value="OFF_FOR_ALL">Off for all</option>
                  <option value="MUTUAL_OFF">Mutual Off</option>
                </select>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Message Stream with per-chat preset or imported gallery wallpaper */}
      <div
        className={`relative flex-1 min-h-0 flex flex-col overflow-hidden ${
          customWallpaperUrl ? 'bg-white' : getWallpaperClass(effectiveWallpaperId)
        }`}
      >
        {customWallpaperUrl && (
          <img
            src={customWallpaperUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover z-0"
            style={{ opacity: customWallpaperOpacity }}
          />
        )}
        <div className="flex-1 overflow-y-auto thin-scroll relative z-10">
          <div className={`${docked ? 'px-4 py-4' : 'max-w-3xl mx-auto px-6 py-5'}`}>
          {page?.hasMore && (
            <div className="flex justify-center pb-3">
              <button
                onClick={() => void loadOlderMessages(conv.id)}
                disabled={page.loadingMore}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#F3F4F6] text-[11px] font-medium text-[#4B5563] hover:bg-[#E5E7EB] cursor-pointer"
              >
                <ChevronUp className="h-3 w-3" />
                {page.loadingMore ? 'Loading…' : 'Earlier'}
              </button>
            </div>
          )}

          {page?.loading && (
            <div className="space-y-3 py-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className={`flex ${i % 2 === 0 ? 'justify-end' : 'justify-start'}`}>
                  <div className="h-11 w-48 rounded-2xl bg-[#F3F4F6] animate-pulse" />
                </div>
              ))}
            </div>
          )}

          {!page?.loading && visibleMessages.length === 0 && (
            <div className="py-16 text-center text-[12.5px] text-[#9CA3AF]">
              Say hi to @{peerHandle} — chat by @handle, phone optional.
            </div>
          )}

          <div className="space-y-3">
            {visibleMessages.map((msg: MessageDTO, idx) => {
              const isMine = msg.senderId === me?.id;
              const isEditing = editingMsgId === msg.id;
              const prevMsg = idx > 0 ? visibleMessages[idx - 1] : null;
              const showDateDivider =
                !prevMsg || getDateKey(prevMsg.createdAt) !== getDateKey(msg.createdAt);
              const isPoll = msg.type === 'poll' && msg.poll;
              const useBlueBubble = isMine && isBusinessConv;

              return (
                <div key={msg.clientMessageId || msg.id}>
                  {showDateDivider && (
                    <div className="flex justify-center my-3">
                      <span className="text-[10.5px] font-medium text-[#9CA3AF]">
                        {formatDateDivider(msg.createdAt)}
                      </span>
                    </div>
                  )}

                  <div
                    className={`group relative flex items-start gap-2 animate-msg-reveal ${
                      isMine ? 'justify-end' : 'justify-start'
                    } ${msg.optimistic ? 'opacity-70' : ''}`}
                  >
                    {!isMine && (
                      <Avatar
                        name={msg.senderName}
                        color={msg.senderAvatarColor}
                        src={conv.participants.find((p) => p.userId === msg.senderId)?.avatarUrl}
                        userId={msg.senderId}
                        size="xs"
                      />
                    )}

                    <div
                      className={`relative flex flex-col max-w-[82%] ${
                        isMine ? 'items-end' : 'items-start'
                      }`}
                    >
                      {/* Hover actions */}
                      {!msg.deletedAt && !msg.optimistic && (
                        <div
                          className={`hidden group-hover:flex items-center gap-0.5 absolute -top-3.5 bg-white border border-[#EAEAEA] rounded-full px-1 py-0.5 shadow-sm z-20 ${
                            isMine ? 'right-1' : 'left-1'
                          }`}
                        >
                          <button
                            onClick={() => setEmojiMenuFor(emojiMenuFor === msg.id ? null : msg.id)}
                            className="p-1 text-[#6B7280] hover:text-[#111111] cursor-pointer"
                            aria-label="React"
                          >
                            <Smile className="h-3 w-3" />
                          </button>
                          <button
                            onClick={() => setReplyingTo(msg)}
                            className="p-1 text-[#6B7280] hover:text-[#111111] cursor-pointer"
                            aria-label="Reply"
                          >
                            <CornerUpLeft className="h-3 w-3" />
                          </button>
                          <button
                            onClick={() => void toggleBookmark(msg.id)}
                            className={`p-1 cursor-pointer ${
                              msg.bookmarked ? 'text-[#111111]' : 'text-[#6B7280] hover:text-[#111111]'
                            }`}
                            aria-label="Bookmark"
                          >
                            <Bookmark className="h-3 w-3" />
                          </button>
                          {isMine && msg.type === 'text' && (
                            <button
                              onClick={() => {
                                setEditingMsgId(msg.id);
                                setEditDraft(msg.content);
                              }}
                              className="p-1 text-[#6B7280] hover:text-[#111111] cursor-pointer"
                              aria-label="Edit"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          )}
                          {isMine && (
                            <button
                              onClick={() => void deleteMessage(msg.id)}
                              className="p-1 text-[#6B7280] hover:text-rose-600 cursor-pointer"
                              aria-label="Delete"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      )}

                      {emojiMenuFor === msg.id && (
                        <div
                          className={`absolute top-5 flex items-center gap-0.5 bg-white border border-[#EAEAEA] rounded-full px-1.5 py-1 shadow-lg z-30 ${
                            isMine ? 'right-0' : 'left-0'
                          }`}
                        >
                          {QUICK_EMOJIS.slice(0, 6).map((em) => (
                            <button
                              key={em}
                              onClick={() => {
                                setEmojiMenuFor(null);
                                void toggleReaction(msg.id, em);
                              }}
                              className="h-6.5 w-6.5 rounded-full hover:bg-[#F3F4F6] text-sm cursor-pointer"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      )}

                      {isPoll ? (
                        <PollCard
                          poll={msg.poll!}
                          onVote={(pollId, optionId) => void votePoll(pollId, optionId)}
                        />
                      ) : isStickerMessage(msg) && !msg.deletedAt && msg.attachments[0] ? (
                        <div className="group/stk relative">
                          <img
                            src={msg.attachments[0].url}
                            alt={msg.content || 'Sticker'}
                            className="h-36 w-36 object-contain select-none drop-shadow-xs transition-transform hover:scale-105"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              void saveSticker({
                                label: (msg.content || 'Sticker')
                                  .replace(/^\[sticker:|\]$/g, '')
                                  .slice(0, 32) || 'Sticker',
                                packId: 'saved',
                                imageUrl: msg.attachments[0].url,
                              })
                            }
                            title="Save sticker"
                            className="opacity-0 group-hover/stk:opacity-100 absolute -bottom-1 right-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#E5E7EB] shadow-sm text-[10.5px] font-medium text-[#111111] hover:bg-[#F5F5F5] cursor-pointer transition-opacity"
                          >
                            <Bookmark className="h-2.5 w-2.5" />
                            <span>Save</span>
                          </button>
                        </div>
                      ) : (
                        <div
                          className={`rounded-2xl px-3.5 py-2.5 ${
                            msg.deletedAt
                              ? 'bg-[#F9FAFB]/95 text-[#9CA3AF] italic border border-dashed border-[#E5E7EB]'
                              : useBlueBubble
                                ? 'bg-[#3B82F6] text-white'
                                : isMine
                                  ? `${activeTheme.bubbleBg} text-white shadow-xs`
                                  : customWallpaperUrl
                                    ? 'bg-white/90 backdrop-blur-sm text-[#111111] border border-black/5 shadow-xs'
                                    : 'bg-[#F3F4F6] text-[#111111]'
                          }`}
                        >
                          {!msg.deletedAt && !isMine && (
                            <div className="text-[11px] font-semibold text-[#111111] mb-0.5">
                              {msg.senderName}
                            </div>
                          )}

                          {msg.replyPreview && !msg.deletedAt && (
                            <div
                              className={`mb-1.5 pl-2 border-l-2 text-[11px] ${
                                useBlueBubble
                                  ? 'border-white/50 text-white/80'
                                  : 'border-[#D1D5DB] text-[#6B7280]'
                              }`}
                            >
                              <span className="font-medium">{msg.replyPreview.senderName}:</span>{' '}
                              {msg.replyPreview.content || msg.replyPreview.type}
                            </div>
                          )}

                          {msg.deletedAt ? (
                            <p className="text-[12.5px]">Deleted message</p>
                          ) : isEditing ? (
                            <div className="space-y-1.5 min-w-[180px]">
                              <input
                                type="text"
                                autoFocus
                                value={editDraft}
                                onChange={(e) => setEditDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    void editMessage(msg.id, editDraft);
                                    setEditingMsgId(null);
                                  } else if (e.key === 'Escape') {
                                    setEditingMsgId(null);
                                  }
                                }}
                                className="w-full px-2 py-1 rounded-lg border border-[#D1D5DB] bg-white text-[#111111] text-[13px] focus:outline-none"
                              />
                              <div className="flex gap-2 text-[11px]">
                                <button
                                  onClick={() => {
                                    void editMessage(msg.id, editDraft);
                                    setEditingMsgId(null);
                                  }}
                                  className="px-2 py-0.5 rounded bg-[#111111] text-white cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  onClick={() => setEditingMsgId(null)}
                                  className="text-[#6B7280] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {msg.content &&
                                msg.type !== 'voice' &&
                                msg.type !== 'file' && (
                                  <p className={`${msgTextSizeCls} whitespace-pre-wrap break-words`}>
                                    {renderSafeMessageText(msg.content, useBlueBubble)}
                                  </p>
                                )}

                              {msg.attachments.filter((a) => a.mimeType.startsWith('image/')).length >
                                0 && (
                                <div className="grid grid-cols-1 gap-1.5 max-w-[240px]">
                                  {msg.attachments
                                    .filter((a) => a.mimeType.startsWith('image/'))
                                    .slice(0, 4)
                                    .map((att) => (
                                      <button
                                        key={att.id}
                                        onClick={() => setLightboxMedia(att)}
                                        className="overflow-hidden rounded-xl aspect-[4/3] bg-black/5 cursor-pointer"
                                      >
                                        <img
                                          src={att.url}
                                          alt={att.fileName}
                                          loading="lazy"
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover"
                                        />
                                      </button>
                                    ))}
                                </div>
                              )}

                              {msg.type === 'voice' && (
                                <VoiceNoteRow
                                  url={msg.attachments[0]?.url ?? 'voice://demo'}
                                  durationMs={msg.attachments[0]?.durationMs ?? 15000}
                                />
                              )}

                              {msg.type === 'file' && (
                                <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB]">
                                  <FileText className="h-3.5 w-3.5 text-[#6B7280]" />
                                  <div className="min-w-0">
                                    <div className="text-[12px] font-medium truncate max-w-[160px] text-[#111111]">
                                      {msg.attachments[0]?.fileName ?? msg.content}
                                    </div>
                                    <div className="text-[10px] font-mono text-[#9CA3AF]">
                                      {formatFileSize(msg.attachments[0]?.size ?? 124000)}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {msg.failed && msg.clientMessageId && (
                        <button
                          onClick={() => void retryMessage(conv.id, msg.clientMessageId!)}
                          className="mt-1 inline-flex items-center gap-1 text-[11px] text-rose-600 underline cursor-pointer"
                        >
                          <AlertCircle className="h-3 w-3" />
                          Retry
                          <RotateCcw className="h-2.5 w-2.5" />
                        </button>
                      )}

                      {/* Reaction Pills + Timestamp Row (CHATTRI exact style) */}
                      <div className="mt-1 px-0.5 flex items-center gap-2 text-[10.5px] font-mono text-[#9CA3AF] tabular-nums">
                        {msg.reactions.length > 0 && !msg.deletedAt && (
                          <div className="flex items-center gap-1">
                            {msg.reactions.map((r) => (
                              <button
                                key={r.emoji}
                                onClick={() => void toggleReaction(msg.id, r.emoji)}
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[11px] font-sans text-[#111111] cursor-pointer"
                              >
                                <span>{r.emoji}</span>
                                <span className="font-mono text-[10px] text-[#6B7280]">{r.count}</span>
                              </button>
                            ))}
                          </div>
                        )}
                        <span>{formatTimeShort(msg.createdAt)}</span>
                        {isMine && !msg.deletedAt && (
                          <TickIcon state={msg.readReceipt.tickState} />
                        )}
                      </div>
                    </div>

                    {isMine && me && (
                      <Avatar name={me.displayName} color={me.avatarColor} src={me.avatarUrl} userId={me.id} size="xs" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {typingUsers.length > 0 && (
            <div
              className="flex items-end gap-2 pt-3 animate-msg-reveal"
              aria-live="polite"
              aria-label={`${typingUsers.map((u) => u.displayName.split(' ')[0]).join(', ')} is typing`}
            >
              <Avatar
                name={typingUsers[0].displayName}
                color={
                  conv.participants.find((p) => p.userId === typingUsers[0].userId)?.avatarColor ??
                  conv.avatarColor
                }
                src={
                  conv.participants.find((p) => p.userId === typingUsers[0].userId)?.avatarUrl ??
                  null
                }
                userId={typingUsers[0].userId}
                size="xs"
              />
              <div
                className={`inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl rounded-bl-md border ${
                  customWallpaperUrl
                    ? 'bg-white/92 backdrop-blur-md border-black/10 shadow-xs'
                    : `${activeTheme.softBg} ${activeTheme.border}`
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full typing-dot"
                  style={{ backgroundColor: activeTheme.swatch }}
                />
                <span
                  className="h-2 w-2 rounded-full typing-dot"
                  style={{ backgroundColor: activeTheme.swatch }}
                />
                <span
                  className="h-2 w-2 rounded-full typing-dot"
                  style={{ backgroundColor: activeTheme.swatch }}
                />
              </div>
              {typingUsers.length > 1 && (
                <span className="text-[11px] text-[#6B7280] pb-1">
                  {typingUsers.map((u) => u.displayName.split(' ')[0]).join(', ')}
                </span>
              )}
            </div>
          )}

          <div ref={bottomRef} />
          </div>
        </div>
      </div>

      {/* CHATTRI Minimal White Composer with Solid Black Send Button */}
      <footer className="bg-white border-t border-[#EDEDED] px-4 py-3 shrink-0 relative z-20">
        <div className={`${docked ? '' : 'max-w-3xl mx-auto'} relative`}>
          {composerEmojiOpen && (
            <StickerEmojiPicker
              savedStickers={stickers}
              onPickEmoji={(em) => setDraft((d) => d + em)}
              onSendSticker={(stk) => {
                void sendMessage(conv.id, {
                  content: `[sticker:${stk.label}]`,
                  type: 'image',
                  attachments: [
                    {
                      url: stk.imageUrl,
                      fileName: `sticker-${stk.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`,
                      mimeType: stk.imageUrl.startsWith('data:image/svg+xml')
                        ? 'image/svg+xml'
                        : 'image/png',
                      size: stk.imageUrl.length,
                    },
                  ],
                });
              }}
              onSaveSticker={saveSticker}
              onDeleteSticker={deleteSticker}
              onClose={() => setComposerEmojiOpen(false)}
            />
          )}

          {replyingTo && (
            <div className="mb-2 px-3 py-1.5 rounded-xl bg-[#F5F5F5] flex items-center justify-between gap-2 text-[11.5px]">
              <span className="truncate text-[#4B5563]">
                Replying to <strong className="text-[#111111]">{replyingTo.senderName}</strong>:{' '}
                {replyingTo.content || replyingTo.type}
              </span>
              <button
                onClick={() => setReplyingTo(null)}
                className="text-[#9CA3AF] hover:text-[#111111] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.pdf,.doc,.docx,.txt"
            onChange={handleFileChange}
            className="hidden"
          />

          {recording ? (
            <div className="h-11 px-3.5 rounded-2xl border border-rose-200 bg-rose-50 flex items-center justify-between">
              <div className="flex items-center gap-2 text-[12.5px] text-rose-700 font-medium">
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
                <span>Recording</span>
                <span className="font-mono tabular-nums">{formatDuration(recordSec)}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => stopVoiceRecording(false)}
                  className="text-xs text-[#6B7280] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() => stopVoiceRecording(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#111111] text-white text-xs cursor-pointer"
                >
                  <Square className="h-2.5 w-2.5 fill-current" />
                  Send
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#EAEAEA] bg-white px-3 py-2 focus-within:border-[#D4D4D4] transition-colors">
              <input
                type="text"
                value={draft}
                spellCheck={spellCheck}
                onChange={(e) => handleDraftChange(e.target.value)}
                onKeyDown={(e) => {
                  if (enterToSend && e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  } else if (!enterToSend && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder={`Message @${peerHandle}…`}
                aria-label="Message input"
                className="w-full text-[13px] text-[#111111] placeholder:text-[#9CA3AF] bg-transparent focus:outline-none py-0.5"
              />

              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach file"
                    className="h-7 w-7 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#6B7280] flex items-center justify-center cursor-pointer"
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => void startVoiceRecording()}
                    title="Voice note"
                    className="h-7 w-7 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#6B7280] flex items-center justify-center cursor-pointer"
                  >
                    <Mic className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setPollModalOpen(true)}
                    title="Create poll"
                    className="h-7 w-7 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#6B7280] flex items-center justify-center cursor-pointer"
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setComposerEmojiOpen((v) => !v)}
                    title="Emoji"
                    className="h-7 w-7 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#6B7280] flex items-center justify-center cursor-pointer"
                  >
                    <Smile className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  onClick={() => void handleSend()}
                  disabled={!draft.trim()}
                  aria-label="Send message"
                  className="h-8 w-8 rounded-full bg-[#111111] hover:bg-[#262626] disabled:opacity-30 text-white flex items-center justify-center cursor-pointer transition-opacity"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </footer>
    </section>

    {chatSettingsOpen && (
      <ChatSettingsPanel
        conv={conv}
        peerParticipant={peerParticipant}
        peerHandle={peerHandle}
        isBusinessConv={isBusinessConv}
        onClose={() => setChatSettingsOpen(false)}
        onOpenFullProfile={() => {
          if (peerParticipant) {
            setViewingProfileUserId(peerParticipant.userId);
          }
        }}
      />
    )}
    </div>
  );
}
