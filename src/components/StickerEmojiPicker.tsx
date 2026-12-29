import { useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  Plus,
  Search,
  Sparkles,
  Sticker,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import {
  BUILT_IN_STICKER_PACKS,
  EMOJI_CATEGORIES,
  STICKER_PALETTES,
  createTextStickerDataUrl,
  imageFileToStickerDataUrl,
} from '../lib/stickers.ts';
import type { StickerDTO } from '../shared/types.ts';

type PickerTab = 'emoji' | 'stickers' | 'create';

interface StickerEmojiPickerProps {
  savedStickers: StickerDTO[];
  onPickEmoji: (emoji: string) => void;
  onSendSticker: (sticker: { label: string; imageUrl: string }) => void;
  onSaveSticker: (sticker: { label: string; packId?: string; imageUrl: string }) => Promise<boolean>;
  onDeleteSticker: (stickerId: string) => Promise<void>;
  onClose: () => void;
}

const QUICK_CREATE_EMOJIS = ['😎', '🔥', '😂', '❤️', '🚀', '💯', '👋', '🥳', '✨', '☕', '🎯', '🙏'];
const SHAPES: Array<{ id: 'rounded' | 'pill' | 'circle' | 'bubble'; label: string }> = [
  { id: 'rounded', label: 'Card' },
  { id: 'pill', label: 'Pill' },
  { id: 'circle', label: 'Badge' },
  { id: 'bubble', label: 'Bubble' },
];

export function StickerEmojiPicker({
  savedStickers,
  onPickEmoji,
  onSendSticker,
  onSaveSticker,
  onDeleteSticker,
  onClose,
}: StickerEmojiPickerProps) {
  const [tab, setTab] = useState<PickerTab>('stickers');
  const [emojiCategory, setEmojiCategory] = useState<string>('smileys');
  const [search, setSearch] = useState('');
  const [activePackId, setActivePackId] = useState<string>(savedStickers.length > 0 ? 'saved' : 'vibes');

  // Create custom sticker state
  const [createMode, setCreateMode] = useState<'text' | 'photo'>('text');
  const [customText, setCustomText] = useState('HELLO');
  const [customEmoji, setCustomEmoji] = useState('😎');
  const [paletteId, setPaletteId] = useState<string>(STICKER_PALETTES[0].id);
  const [shape, setShape] = useState<'rounded' | 'pill' | 'circle' | 'bubble'>('bubble');
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoCaption, setPhotoCaption] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const uploadedFileRef = useRef<File | null>(null);

  const palette = STICKER_PALETTES.find((p) => p.id === paletteId) ?? STICKER_PALETTES[0];

  const liveTextPreview = useMemo(
    () =>
      createTextStickerDataUrl({
        text: customText || 'ATLINE',
        emoji: customEmoji,
        bg: palette.bg,
        bg2: palette.bg2,
        fg: palette.fg,
        shape,
      }),
    [customText, customEmoji, palette, shape],
  );

  const savedUrls = useMemo(() => new Set(savedStickers.map((s) => s.imageUrl)), [savedStickers]);

  const activeEmojis = useMemo(() => {
    const cat = EMOJI_CATEGORIES.find((c) => c.id === emojiCategory) ?? EMOJI_CATEGORIES[0];
    return cat.emojis;
  }, [emojiCategory]);

  const activePack = BUILT_IN_STICKER_PACKS.find((p) => p.id === activePackId) ?? BUILT_IN_STICKER_PACKS[0];

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    uploadedFileRef.current = file;
    try {
      const dataUrl = await imageFileToStickerDataUrl(file, photoCaption);
      setPhotoPreview(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create sticker from photo.');
    }
  };

  const handleCaptionChange = async (val: string) => {
    setPhotoCaption(val);
    if (uploadedFileRef.current) {
      try {
        const dataUrl = await imageFileToStickerDataUrl(uploadedFileRef.current, val);
        setPhotoPreview(dataUrl);
      } catch {
        // ignore transient preview error
      }
    }
  };

  const handleSaveCustom = async (alsoSend: boolean) => {
    const imageUrl = createMode === 'photo' ? photoPreview : liveTextPreview;
    if (!imageUrl) {
      setError(createMode === 'photo' ? 'Upload a photo first.' : 'Enter a short label.');
      return;
    }
    const label = (createMode === 'photo' ? photoCaption || 'Photo sticker' : customText || 'Custom').trim().slice(0, 32);
    setError('');
    setSaving(true);
    try {
      const ok = await onSaveSticker({ label, packId: 'custom', imageUrl });
      if (ok) {
        if (alsoSend) {
          onSendSticker({ label, imageUrl });
          onClose();
        } else {
          setActivePackId('saved');
          setTab('stickers');
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const filteredBuiltIn = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activePack.stickers;
    return BUILT_IN_STICKER_PACKS.flatMap((p) => p.stickers).filter((s) =>
      s.label.toLowerCase().includes(q),
    );
  }, [activePack, search]);

  const filteredSaved = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return savedStickers;
    return savedStickers.filter((s) => s.label.toLowerCase().includes(q));
  }, [savedStickers, search]);

  return (
    <div
      className="absolute bottom-full left-0 mb-2 w-[332px] sm:w-[360px] bg-white border border-[#E5E7EB] rounded-2xl shadow-[0_20px_50px_rgba(17,17,17,0.14)] overflow-hidden z-40 flex flex-col"
      style={{ maxHeight: '420px' }}
    >
      {/* Top Tabs */}
      <div className="px-2.5 pt-2.5 pb-2 border-b border-[#F3F4F6] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-[#F3F4F6] p-0.5 rounded-xl flex-1">
          {(
            [
              { id: 'emoji', label: 'Emoji', icon: Smile },
              { id: 'stickers', label: 'Stickers', icon: Sticker },
              { id: 'create', label: 'Create', icon: Plus },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex-1 py-1.5 px-2 rounded-lg text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-all ${
                  active ? 'bg-white text-[#111111] shadow-xs' : 'text-[#6B7280] hover:text-[#111111]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close picker"
          className="h-7 w-7 rounded-lg text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#111111] flex items-center justify-center cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* ───── EMOJI TAB ───── */}
      {tab === 'emoji' && (
        <div className="flex flex-col min-h-0 flex-1">
          <div className="px-2.5 py-1.5 border-b border-[#F3F4F6] flex items-center gap-1 overflow-x-auto">
            {EMOJI_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setEmojiCategory(cat.id)}
                className={`px-2 py-1 rounded-lg text-[11.5px] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                  emojiCategory === cat.id
                    ? 'bg-[#111111] text-white font-medium'
                    : 'text-[#6B7280] hover:bg-[#F3F4F6]'
                }`}
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            ))}
          </div>
          <div className="p-2.5 overflow-y-auto thin-scroll grid grid-cols-8 gap-1 flex-1">
            {activeEmojis.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => onPickEmoji(em)}
                className="h-9 w-9 rounded-xl hover:bg-[#F3F4F6] text-[20px] flex items-center justify-center cursor-pointer transition-transform hover:scale-110"
              >
                {em}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ───── STICKERS TAB ───── */}
      {tab === 'stickers' && (
        <div className="flex flex-col min-h-0 flex-1">
          {/* Search + Pack Strip */}
          <div className="px-2.5 pt-2 pb-1.5 space-y-2 border-b border-[#F3F4F6]">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#9CA3AF] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search stickers…"
                className="w-full h-8 pl-8 pr-2.5 rounded-xl bg-[#F3F4F6] text-[12px] text-[#111111] placeholder:text-[#9CA3AF] focus:outline-none"
              />
            </div>

            {!search.trim() && (
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setActivePackId('saved')}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                    activePackId === 'saved'
                      ? 'bg-[#111111] text-white'
                      : 'bg-[#F3F4F6] text-[#4B5563] hover:bg-[#E5E7EB]'
                  }`}
                >
                  <Bookmark className="h-3 w-3" />
                  <span>Saved ({savedStickers.length})</span>
                </button>
                {BUILT_IN_STICKER_PACKS.map((pack) => (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => setActivePackId(pack.id)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                      activePackId === pack.id
                        ? 'bg-[#111111] text-white'
                        : 'bg-[#F3F4F6] text-[#4B5563] hover:bg-[#E5E7EB]'
                    }`}
                  >
                    <span>{pack.icon}</span>
                    <span>{pack.name.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sticker Grid */}
          <div className="p-2.5 overflow-y-auto thin-scroll flex-1">
            {activePackId === 'saved' && !search.trim() ? (
              filteredSaved.length === 0 ? (
                <div className="py-10 text-center space-y-2.5">
                  <Sparkles className="h-6 w-6 text-[#9CA3AF] mx-auto" />
                  <p className="text-[12px] text-[#6B7280] max-w-[210px] mx-auto">
                    No saved stickers yet. Create your own or bookmark stickers from packs!
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('create')}
                    className="px-3.5 py-1.5 rounded-full bg-[#111111] text-white text-[11.5px] font-semibold cursor-pointer"
                  >
                    Create sticker
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {filteredSaved.map((s) => (
                    <div key={s.id} className="group relative rounded-xl hover:bg-[#F3F4F6] p-1 transition-colors">
                      <button
                        type="button"
                        onClick={() => {
                          onSendSticker({ label: s.label, imageUrl: s.imageUrl });
                          onClose();
                        }}
                        title={`Send "${s.label}"`}
                        className="w-full aspect-square flex items-center justify-center cursor-pointer"
                      >
                        <img
                          src={s.imageUrl}
                          alt={s.label}
                          className="w-full h-full object-contain transition-transform group-hover:scale-105"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteSticker(s.id)}
                        title="Delete saved sticker"
                        aria-label="Delete saved sticker"
                        className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 h-6 w-6 rounded-full bg-white border border-[#E5E7EB] text-[#6B7280] hover:text-rose-600 shadow-xs flex items-center justify-center cursor-pointer transition-opacity"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {(search.trim() ? [...filteredSaved.map((s) => ({ id: s.id, packId: s.packId, label: s.label, imageUrl: s.imageUrl, isSaved: true })), ...filteredBuiltIn.map((s) => ({ ...s, isSaved: false }))] : filteredBuiltIn.map((s) => ({ ...s, isSaved: false }))).map((s) => {
                  const alreadySaved = s.isSaved || savedUrls.has(s.imageUrl);
                  return (
                    <div key={`${s.id}-${s.isSaved ? 'sv' : 'bi'}`} className="group relative rounded-xl hover:bg-[#F3F4F6] p-1 transition-colors">
                      <button
                        type="button"
                        onClick={() => {
                          onSendSticker({ label: s.label, imageUrl: s.imageUrl });
                          onClose();
                        }}
                        title={`Send "${s.label}"`}
                        className="w-full aspect-square flex items-center justify-center cursor-pointer"
                      >
                        <img
                          src={s.imageUrl}
                          alt={s.label}
                          className="w-full h-full object-contain transition-transform group-hover:scale-105"
                        />
                      </button>
                      {s.isSaved ? (
                        <button
                          type="button"
                          onClick={() => void onDeleteSticker(s.id)}
                          title="Delete sticker"
                          className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 h-6 w-6 rounded-full bg-white border border-[#E5E7EB] text-[#6B7280] hover:text-rose-600 shadow-xs flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={alreadySaved}
                          onClick={() => void onSaveSticker({ label: s.label, packId: s.packId, imageUrl: s.imageUrl })}
                          title={alreadySaved ? 'Saved' : 'Save sticker'}
                          className={`opacity-0 group-hover:opacity-100 absolute top-1 right-1 h-6 w-6 rounded-full border shadow-xs flex items-center justify-center cursor-pointer transition-opacity ${
                            alreadySaved
                              ? 'bg-[#111111] border-[#111111] text-white'
                              : 'bg-white border-[#E5E7EB] text-[#6B7280] hover:text-[#111111]'
                          }`}
                        >
                          <Bookmark className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ───── CREATE CUSTOM STICKER TAB ───── */}
      {tab === 'create' && (
        <div className="p-3 overflow-y-auto thin-scroll space-y-2.5 flex-1">
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-[#F3F4F6]">
            <button
              type="button"
              onClick={() => {
                setCreateMode('text');
                setError('');
              }}
              className={`py-1 rounded-lg text-[11.5px] font-semibold cursor-pointer ${
                createMode === 'text' ? 'bg-white text-[#111111] shadow-xs' : 'text-[#6B7280]'
              }`}
            >
              Text sticker
            </button>
            <button
              type="button"
              onClick={() => {
                setCreateMode('photo');
                setError('');
              }}
              className={`py-1 rounded-lg text-[11.5px] font-semibold cursor-pointer ${
                createMode === 'photo' ? 'bg-white text-[#111111] shadow-xs' : 'text-[#6B7280]'
              }`}
            >
              Photo sticker
            </button>
          </div>

          <div className="flex items-center justify-center py-1 bg-[#F8F8F8] rounded-xl border border-dashed border-[#E5E7EB]">
            {createMode === 'text' ? (
              <img src={liveTextPreview} alt="Sticker preview" className="h-24 w-24 object-contain" />
            ) : photoPreview ? (
              <img src={photoPreview} alt="Photo sticker preview" className="h-24 w-24 object-contain" />
            ) : (
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="h-24 flex flex-col items-center justify-center gap-1 text-[11.5px] text-[#6B7280] hover:text-[#111111] cursor-pointer"
              >
                <Camera className="h-5 w-5" />
                <span>Upload photo</span>
              </button>
            )}
          </div>

          {createMode === 'text' ? (
            <>
              <input
                type="text"
                maxLength={14}
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder="Caption (e.g. ON MY WAY)"
                className="w-full h-8.5 px-3 rounded-xl bg-[#F3F4F6] text-[12px] font-semibold text-[#111111] focus:outline-none"
              />
              <div className="flex items-center gap-1 flex-wrap">
                {QUICK_CREATE_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setCustomEmoji(em)}
                    className={`h-7 w-7 rounded-lg text-sm cursor-pointer ${
                      customEmoji === em ? 'bg-[#111111]' : 'bg-[#F3F4F6] hover:bg-[#E5E7EB]'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {STICKER_PALETTES.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPaletteId(p.id)}
                      aria-label={p.label}
                      className={`h-5 w-5 rounded-full cursor-pointer ${
                        paletteId === p.id ? 'ring-2 ring-offset-1 ring-[#111111]' : ''
                      }`}
                      style={{ background: `linear-gradient(135deg, ${p.bg}, ${p.bg2})` }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  {SHAPES.map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => setShape(sh.id)}
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-medium cursor-pointer ${
                        shape === sh.id ? 'bg-[#111111] text-white' : 'bg-[#F3F4F6] text-[#6B7280]'
                      }`}
                    >
                      {sh.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[11.5px] font-medium text-[#111111] cursor-pointer"
                >
                  {photoPreview ? 'Change photo' : 'Choose photo'}
                </button>
                <input
                  type="text"
                  maxLength={18}
                  value={photoCaption}
                  onChange={(e) => void handleCaptionChange(e.target.value)}
                  placeholder="Optional caption…"
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-xl bg-[#F3F4F6] text-[12px] text-[#111111] focus:outline-none"
                />
              </div>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handlePhotoSelect(e)}
                className="hidden"
              />
            </div>
          )}

          {error && <p className="text-[11px] text-rose-600">{error}</p>}

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveCustom(false)}
              className="h-8.5 rounded-full border border-[#E5E7EB] hover:bg-[#F8F8F8] disabled:opacity-50 text-[12px] font-semibold text-[#111111] cursor-pointer"
            >
              Save only
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveCustom(true)}
              className="h-8.5 rounded-full bg-[#111111] hover:bg-[#262626] disabled:opacity-50 text-[12px] font-semibold text-white cursor-pointer"
            >
              {saving ? 'Saving…' : 'Save & send'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
