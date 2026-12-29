export interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  emojis: string[];
}

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'smileys',
    label: 'Smileys',
    icon: '😀',
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇',
      '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😋', '😛',
      '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🥸', '🤩', '🥳', '😏',
      '😒', '😞', '😔', '😟', '😕', '🙁', '😣', '😖', '😫', '😩',
      '🥺', '😢', '😭', '😤', '😠', '😡', '🤯', '😳', '🥵', '🥶',
      '😱', '😨', '😰', '🤔', '🤭', '🤫', '🤥', '😶', '😐', '😴',
    ],
  },
  {
    id: 'gestures',
    label: 'Hands',
    icon: '👍',
    emojis: [
      '👍', '👎', '👌', '🤌', '🤏', '✌️', '🤞', '🤟', '🤘', '🤙',
      '👈', '👉', '👆', '👇', '☝️', '✋', '🤚', '🖐️', '🖖', '👋',
      '🤝', '🙏', '👏', '🙌', '🫶', '💪', '✍️', '🫡', '🫂', '👀',
    ],
  },
  {
    id: 'hearts',
    label: 'Hearts',
    icon: '❤️',
    emojis: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💖',
      '💗', '💓', '💞', '💕', '💘', '💝', '🔥', '✨', '⭐', '🌟',
      '💫', '💥', '💯', '✅', '⚡', '💎', '👑', '🎯', '🚀', '💡',
    ],
  },
  {
    id: 'fun',
    label: 'Party',
    icon: '🎉',
    emojis: [
      '🎉', '🎊', '🥳', '🎈', '🎁', '🎂', '🍾', '🥂', '🏆', '🥇',
      '🎵', '🎶', '🎧', '🎮', '🎬', '📸', '🎨', '☕', '🍕', '🍔',
      '🍟', '🌮', '🍣', '🍩', '🍦', '🧋', '🍿', '🌈', '☀️', '🌙',
    ],
  },
  {
    id: 'work',
    label: 'Work',
    icon: '💻',
    emojis: [
      '💻', '📱', '⌨️', '🖥️', '📊', '📈', '📉', '📅', '📌', '📎',
      '📝', '📁', '🔒', '🔑', '⚙️', '🛠️', '🧪', '📣', '💬', '📧',
      '⏰', '⏳', '🧠', '🤝', '🏢', '🌍', '✈️', '🚗', '📦', '🧾',
    ],
  },
];

export interface BuiltInSticker {
  id: string;
  packId: string;
  label: string;
  imageUrl: string;
}

export interface StickerPack {
  id: string;
  name: string;
  icon: string;
  stickers: BuiltInSticker[];
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function makeDieCutSvgDataUrl(opts: {
  bg: string;
  bg2: string;
  fg: string;
  topText: string;
  emoji?: string;
  rotate?: number;
  shape?: 'pill' | 'circle' | 'rounded' | 'bubble';
}): string {
  const rotate = opts.rotate ?? -4;
  const shape = opts.shape ?? 'rounded';
  const id = `g${Math.abs(hashStr(opts.topText + opts.bg))}`;

  let shapeSvg = '';
  if (shape === 'circle') {
    shapeSvg = `
      <circle cx="128" cy="128" r="96" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="2" />
      <circle cx="128" cy="128" r="84" fill="url(#${id})" />
    `;
  } else if (shape === 'pill') {
    shapeSvg = `
      <rect x="16" y="64" width="224" height="128" rx="64" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="2" />
      <rect x="28" y="76" width="200" height="104" rx="52" fill="url(#${id})" />
    `;
  } else if (shape === 'bubble') {
    shapeSvg = `
      <path d="M52 54 H204 A36 36 0 0 1 240 90 V158 A36 36 0 0 1 204 194 H104 L60 226 L68 194 H52 A36 36 0 0 1 16 158 V90 A36 36 0 0 1 52 54 Z" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="2" />
      <path d="M56 66 H200 A26 26 0 0 1 226 92 V156 A26 26 0 0 1 200 182 H98 L72 201 L78 182 H56 A26 26 0 0 1 30 156 V92 A26 26 0 0 1 56 66 Z" fill="url(#${id})" />
    `;
  } else {
    shapeSvg = `
      <rect x="26" y="42" width="204" height="172" rx="44" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="2" />
      <rect x="38" y="54" width="180" height="148" rx="34" fill="url(#${id})" />
    `;
  }

  const fontSize = opts.topText.length > 9 ? 26 : opts.topText.length > 6 ? 31 : 38;
  const emojiSvg = opts.emoji
    ? `<text x="128" y="${shape === 'pill' ? 124 : 118}" text-anchor="middle" font-size="${shape === 'pill' ? 42 : 56}">${escapeXml(opts.emoji)}</text>`
    : '';
  const textY = opts.emoji ? (shape === 'pill' ? 158 : 172) : 138;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
    <defs>
      <linearGradient id="${id}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${opts.bg}" />
        <stop offset="100%" stop-color="${opts.bg2}" />
      </linearGradient>
      <filter id="sh" x="-15%" y="-15%" width="130%" height="140%">
        <feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="#111111" flood-opacity="0.16" />
      </filter>
    </defs>
    <g filter="url(#sh)" transform="rotate(${rotate} 128 128)">
      ${shapeSvg}
      ${emojiSvg}
      <text x="128" y="${textY}" text-anchor="middle" fill="${opts.fg}" font-family="Inter, -apple-system, BlinkMacSystemFont, sans-serif" font-weight="900" font-size="${fontSize}" letter-spacing="-0.5">${escapeXml(opts.topText)}</text>
    </g>
  </svg>`;

  return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
}

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

export const BUILT_IN_STICKER_PACKS: StickerPack[] = [
  {
    id: 'vibes',
    name: 'Atline Vibes',
    icon: '😎',
    stickers: [
      { id: 'vb-1', packId: 'vibes', label: 'HEY!', imageUrl: makeDieCutSvgDataUrl({ bg: '#111111', bg2: '#27272A', fg: '#FFFFFF', topText: 'HEY!', emoji: '👋', shape: 'bubble', rotate: -5 }) },
      { id: 'vb-2', packId: 'vibes', label: 'ON IT', imageUrl: makeDieCutSvgDataUrl({ bg: '#2563EB', bg2: '#4F46E5', fg: '#FFFFFF', topText: 'ON IT!', emoji: '🚀', shape: 'pill', rotate: 4 }) },
      { id: 'vb-3', packId: 'vibes', label: 'SO TRUE', imageUrl: makeDieCutSvgDataUrl({ bg: '#059669', bg2: '#0D9488', fg: '#FFFFFF', topText: '100%', emoji: '💯', shape: 'circle', rotate: -6 }) },
      { id: 'vb-4', packId: 'vibes', label: 'BRB', imageUrl: makeDieCutSvgDataUrl({ bg: '#F59E0B', bg2: '#EA580C', fg: '#FFFFFF', topText: 'BRB', emoji: '☕', shape: 'rounded', rotate: 3 }) },
      { id: 'vb-5', packId: 'vibes', label: 'SAY LESS', imageUrl: makeDieCutSvgDataUrl({ bg: '#7C3AED', bg2: '#4F46E5', fg: '#FFFFFF', topText: 'SAY LESS', emoji: '😎', shape: 'pill', rotate: -3 }) },
      { id: 'vb-6', packId: 'vibes', label: 'THANKS', imageUrl: makeDieCutSvgDataUrl({ bg: '#E11D48', bg2: '#F43F5E', fg: '#FFFFFF', topText: 'THANKS!', emoji: '🙏', shape: 'bubble', rotate: 4 }) },
    ],
  },
  {
    id: 'reactions',
    name: 'Reactions',
    icon: '😂',
    stickers: [
      { id: 'rx-1', packId: 'reactions', label: 'LOL', imageUrl: makeDieCutSvgDataUrl({ bg: '#FACC15', bg2: '#F59E0B', fg: '#111111', topText: 'LOL!!', emoji: '😂', shape: 'circle', rotate: -6 }) },
      { id: 'rx-2', packId: 'reactions', label: 'FIRE', imageUrl: makeDieCutSvgDataUrl({ bg: '#EA580C', bg2: '#DC2626', fg: '#FFFFFF', topText: 'FIRE!', emoji: '🔥', shape: 'rounded', rotate: 5 }) },
      { id: 'rx-3', packId: 'reactions', label: 'WHOA', imageUrl: makeDieCutSvgDataUrl({ bg: '#0F172A', bg2: '#334155', fg: '#FFFFFF', topText: 'WHOA!', emoji: '🤯', shape: 'circle', rotate: 4 }) },
      { id: 'rx-4', packId: 'reactions', label: 'NICE', imageUrl: makeDieCutSvgDataUrl({ bg: '#10B981', bg2: '#059669', fg: '#FFFFFF', topText: 'NOICE', emoji: '👌', shape: 'pill', rotate: -4 }) },
      { id: 'rx-5', packId: 'reactions', label: 'LOVE IT', imageUrl: makeDieCutSvgDataUrl({ bg: '#EC4899', bg2: '#E11D48', fg: '#FFFFFF', topText: 'LOVE IT', emoji: '🥰', shape: 'bubble', rotate: -3 }) },
      { id: 'rx-6', packId: 'reactions', label: 'WAIT', imageUrl: makeDieCutSvgDataUrl({ bg: '#6366F1', bg2: '#3B82F6', fg: '#FFFFFF', topText: 'HOLD ON', emoji: '👀', shape: 'rounded', rotate: 4 }) },
    ],
  },
  {
    id: 'work',
    name: 'Work & Ship',
    icon: '🚀',
    stickers: [
      { id: 'wk-1', packId: 'work', label: 'SHIPPED', imageUrl: makeDieCutSvgDataUrl({ bg: '#111111', bg2: '#0F172A', fg: '#FFFFFF', topText: 'SHIPPED', emoji: '✅', shape: 'pill', rotate: -3 }) },
      { id: 'wk-2', packId: 'work', label: 'LGTM', imageUrl: makeDieCutSvgDataUrl({ bg: '#16A34A', bg2: '#15803D', fg: '#FFFFFF', topText: 'LGTM!', emoji: '👍', shape: 'circle', rotate: 5 }) },
      { id: 'wk-3', packId: 'work', label: 'LIVE', imageUrl: makeDieCutSvgDataUrl({ bg: '#DC2626', bg2: '#B91C1C', fg: '#FFFFFF', topText: 'LIVE NOW', emoji: '⚡', shape: 'pill', rotate: -4 }) },
      { id: 'wk-4', packId: 'work', label: 'BIG IDEA', imageUrl: makeDieCutSvgDataUrl({ bg: '#0284C7', bg2: '#2563EB', fg: '#FFFFFF', topText: 'IDEA!', emoji: '💡', shape: 'rounded', rotate: 4 }) },
      { id: 'wk-5', packId: 'work', label: 'ON CALL', imageUrl: makeDieCutSvgDataUrl({ bg: '#334155', bg2: '#1E293B', fg: '#FFFFFF', topText: 'IN CALL', emoji: '🎧', shape: 'bubble', rotate: -4 }) },
      { id: 'wk-6', packId: 'work', label: 'DONE', imageUrl: makeDieCutSvgDataUrl({ bg: '#0D9488', bg2: '#0F766E', fg: '#FFFFFF', topText: 'DONE!', emoji: '🎯', shape: 'circle', rotate: 3 }) },
    ],
  },
  {
    id: 'party',
    name: 'Celebrations',
    icon: '🎉',
    stickers: [
      { id: 'pt-1', packId: 'party', label: 'GG', imageUrl: makeDieCutSvgDataUrl({ bg: '#7C3AED', bg2: '#DB2777', fg: '#FFFFFF', topText: 'GG!!', emoji: '🏆', shape: 'circle', rotate: -5 }) },
      { id: 'pt-2', packId: 'party', label: 'PARTY', imageUrl: makeDieCutSvgDataUrl({ bg: '#F43F5E', bg2: '#F59E0B', fg: '#FFFFFF', topText: 'PARTY!', emoji: '🎉', shape: 'rounded', rotate: 5 }) },
      { id: 'pt-3', packId: 'party', label: 'CHEERS', imageUrl: makeDieCutSvgDataUrl({ bg: '#0F766E', bg2: '#2563EB', fg: '#FFFFFF', topText: 'CHEERS', emoji: '🥂', shape: 'pill', rotate: -3 }) },
      { id: 'pt-4', packId: 'party', label: 'BOOM', imageUrl: makeDieCutSvgDataUrl({ bg: '#111111', bg2: '#E11D48', fg: '#FFFFFF', topText: 'BOOM!', emoji: '💥', shape: 'circle', rotate: 6 }) },
    ],
  },
];

export const STICKER_PALETTES = [
  { id: 'obsidian', bg: '#111111', bg2: '#27272A', fg: '#FFFFFF', label: 'Obsidian' },
  { id: 'cobalt', bg: '#2563EB', bg2: '#4F46E5', fg: '#FFFFFF', label: 'Cobalt' },
  { id: 'emerald', bg: '#10B981', bg2: '#0D9488', fg: '#FFFFFF', label: 'Mint' },
  { id: 'sunset', bg: '#F59E0B', bg2: '#EA580C', fg: '#FFFFFF', label: 'Sunset' },
  { id: 'rose', bg: '#EC4899', bg2: '#E11D48', fg: '#FFFFFF', label: 'Rose' },
  { id: 'sun', bg: '#FACC15', bg2: '#F59E0B', fg: '#111111', label: 'Sun' },
] as const;

export function createTextStickerDataUrl(opts: {
  text: string;
  emoji: string;
  bg: string;
  bg2: string;
  fg: string;
  shape: 'pill' | 'circle' | 'rounded' | 'bubble';
}): string {
  return makeDieCutSvgDataUrl({
    bg: opts.bg,
    bg2: opts.bg2,
    fg: opts.fg,
    topText: (opts.text || 'ATLINE').trim().slice(0, 14).toUpperCase(),
    emoji: opts.emoji,
    shape: opts.shape,
    rotate: -3,
  });
}

/**
 * Converts an uploaded photo into a crisp WhatsApp-style square rounded sticker
 * with a thick white die-cut border and soft shadow as a compact PNG data URL.
 */
export function imageFileToStickerDataUrl(file: File, caption?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please choose an image file.'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Image must be under 10 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const size = 320;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas not supported.'));
          return;
        }
        ctx.clearRect(0, 0, size, size);

        // Die-cut white rounded border with subtle drop shadow
        const drawRoundedRect = (x: number, y: number, w: number, h: number, r: number) => {
          ctx.beginPath();
          ctx.moveTo(x + r, y);
          ctx.lineTo(x + w - r, y);
          ctx.quadraticCurveTo(x + w, y, x + w, y + r);
          ctx.lineTo(x + w, y + h - r);
          ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
          ctx.lineTo(x + r, y + h);
          ctx.quadraticCurveTo(x, y + h, x, y + h - r);
          ctx.lineTo(x, y + r);
          ctx.quadraticCurveTo(x, y, x + r, y);
          ctx.closePath();
        };

        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.22)';
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 6;
        drawRoundedRect(18, 18, size - 36, size - 36, 54);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.restore();

        // Crop center square of image inside white frame
        ctx.save();
        drawRoundedRect(30, 30, size - 60, size - 60, 44);
        ctx.clip();
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 30, 30, size - 60, size - 60);
        ctx.restore();

        // Optional bold meme caption pill at bottom
        const cleanCap = (caption ?? '').trim().slice(0, 18).toUpperCase();
        if (cleanCap) {
          ctx.save();
          ctx.font = '900 28px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 7;
          ctx.strokeStyle = '#FFFFFF';
          ctx.strokeText(cleanCap, size / 2, size - 62);
          ctx.fillStyle = '#111111';
          ctx.fillText(cleanCap, size / 2, size - 62);
          ctx.restore();
        }

        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Helper to identify sticker messages rendered borderless inside ChatPane.
 */
export function isStickerMessage(msg: {
  type: string;
  content?: string;
  attachments?: Array<{ fileName?: string; mimeType?: string }>;
}): boolean {
  if (msg.type !== 'image') return false;
  const att = msg.attachments?.[0];
  if (!att) return false;
  if (att.fileName?.toLowerCase().includes('sticker')) return true;
  if (msg.content?.startsWith('[sticker:')) return true;
  return false;
}
