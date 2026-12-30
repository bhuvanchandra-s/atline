import { create } from 'zustand';
import { io, type Socket } from 'socket.io-client';
import { getOptionalIdToken } from '../lib/firebase.ts';
import { INITIAL_REQUESTS, type MessageRequestItem } from '../lib/handles.ts';
import type {
  AttachmentDTO,
  BookmarkItemDTO,
  CallLogDTO,
  ChatReadReceiptMode,
  ConversationSummaryDTO,
  DefaultReadReceiptMode,
  FolderDTO,
  MessageDTO,
  NotificationItemDTO,
  ProfileDTO,
  PublicProfileFullDTO,
  PublicUserSearchDTO,
  ReadReceiptSummaryDTO,
  StickerDTO,
  ThemeColorKey,
} from '../shared/types.ts';

export type RailTab =
  | 'home'
  | 'chats'
  | 'discover'
  | 'businesses'
  | 'requests'
  | 'calls'
  | 'bookmarks'
  | 'notifications';

export type AuthMode = 'login' | 'new-user' | 'demo';

export interface SavedAccount {
  id: string;
  email: string;
  handle: string;
  displayName: string;
  accountType: 'personal' | 'business';
  phoneNumber?: string;
  website?: string;
  roleTitle: string;
  userId: string;
  authMode: 'new-user' | 'demo';
  startedConvIds: string[];
  lastUsedAt: string;
}

interface MessagePageState {
  items: MessageDTO[];
  nextCursor: string | null;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
}

interface ActiveCallState {
  conversationId: string;
  conversationName: string;
  avatarColor: string;
  mode: 'voice' | 'video';
  startedAt: number;
}

interface TypingUser {
  userId: string;
  displayName: string;
}

interface ChatStore {
  activeUserId: string;
  me: ProfileDTO | null;
  profiles: ProfileDTO[];
  folders: FolderDTO[];
  conversations: ConversationSummaryDTO[];
  activeConversationId: string | null;
  messagesByConv: Record<string, MessagePageState>;
  mediaByConv: Record<string, AttachmentDTO[]>;
  typingByConv: Record<string, TypingUser[]>;
  bookmarks: BookmarkItemDTO[];
  calls: CallLogDTO[];
  notifications: NotificationItemDTO[];
  messageRequests: MessageRequestItem[];

  authMode: AuthMode;
  authChecking: boolean;
  userStartedConvIds: string[];
  savedAccounts: SavedAccount[];

  railTab: RailTab;
  showArchived: boolean;
  searchQuery: string;
  inChatSearchOpen: boolean;
  inChatSearchQuery: string;
  rightPanelOpen: boolean;

  settingsOpen: boolean;
  authModalOpen: boolean;
  chatDrawerOpen: boolean;
  mobileNavOpen: boolean;
  newChatOpen: boolean;
  pollModalOpen: boolean;
  inviteModalOpen: boolean;
  activeCall: ActiveCallState | null;
  lightboxMedia: AttachmentDTO | null;
  viewingProfileUserId: string | null;
  stickers: StickerDTO[];
  toast: { message: string; kind: 'info' | 'error' | 'success' } | null;

  bootstrapped: boolean;
  bootstrapping: boolean;
  connectionState: 'connected' | 'reconnecting' | 'disconnected';
  replyingTo: MessageDTO | null;

  // Actions
  setRailTab: (tab: RailTab) => void;
  setShowArchived: (val: boolean) => void;
  setSearchQuery: (q: string) => void;
  setInChatSearchOpen: (open: boolean) => void;
  setInChatSearchQuery: (q: string) => void;
  setRightPanelOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setAuthModalOpen: (open: boolean) => void;
  setChatDrawerOpen: (open: boolean) => void;
  setMobileNavOpen: (open: boolean) => void;
  setNewChatOpen: (open: boolean) => void;
  setPollModalOpen: (open: boolean) => void;
  setInviteModalOpen: (open: boolean) => void;
  setLightboxMedia: (att: AttachmentDTO | null) => void;
  setReplyingTo: (msg: MessageDTO | null) => void;
  showToast: (message: string, kind?: 'info' | 'error' | 'success') => void;
  dismissToast: () => void;
  acceptMessageRequest: (req: MessageRequestItem) => Promise<void>;
  declineMessageRequest: (req: MessageRequestItem) => void;
  completeLoginAsNewUser: (payload: {
    email: string;
    handle: string;
    displayName: string;
    accountType: 'personal' | 'business';
    phoneNumber?: string;
    website?: string;
    bio?: string;
    gender?: '' | 'male' | 'female' | 'other';
    avatarUrl?: string;
    roleTitle?: string;
    passcode?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  loginWithPasscode: (
    identifier: string,
    passcode: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  requestLoginCode: (
    identifier: string,
  ) => Promise<{
    ok: boolean;
    error?: string;
    channel?: 'email' | 'phone';
    maskedTarget?: string;
    demoCode?: string;
  }>;
  verifyLoginCode: (
    identifier: string,
    code: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  enterGoogleSession: (firebaseIdToken: string) => Promise<{ ok: boolean; error?: string }>;
  restoreSession: () => Promise<void>;
  searchUsers: (query: string) => Promise<PublicUserSearchDTO[]>;
  checkHandleAvailability: (handle: string) => Promise<{
    normalized: string;
    available: boolean;
    reason?: string;
    suggestions: string[];
  }>;
  fetchPublicProfile: (userId: string) => Promise<PublicProfileFullDTO | null>;
  followUser: (userId: string) => Promise<PublicProfileFullDTO | null>;
  unfollowUser: (userId: string) => Promise<PublicProfileFullDTO | null>;
  setViewingProfileUserId: (userId: string | null) => void;
  loadStickers: () => Promise<void>;
  saveSticker: (sticker: { label: string; packId?: string; imageUrl: string }) => Promise<boolean>;
  deleteSticker: (stickerId: string) => Promise<void>;
  deleteAccount: () => Promise<{ ok: boolean; error?: string }>;
  enterDemoWorkspace: () => void;
  signOut: () => void;

  bootstrap: (userIdOverride?: string) => Promise<void>;
  switchUser: (userId: string) => Promise<void>;
  selectConversation: (conversationId: string) => Promise<void>;
  loadOlderMessages: (conversationId: string) => Promise<void>;
  loadSharedMedia: (conversationId: string) => Promise<void>;
  toggleFolder: (folderId: string) => Promise<void>;

  sendMessage: (
    conversationId: string,
    payload: {
      content: string;
      type?: 'text' | 'image' | 'file' | 'voice';
      attachments?: Array<{
        url: string;
        fileName: string;
        mimeType: string;
        size: number;
        durationMs?: number;
      }>;
    },
  ) => Promise<void>;
  retryMessage: (conversationId: string, clientMessageId: string) => Promise<void>;
  editMessage: (messageId: string, content: string) => Promise<void>;
  deleteMessage: (messageId: string) => Promise<void>;
  toggleBookmark: (messageId: string) => Promise<void>;
  toggleReaction: (messageId: string, emoji: string) => Promise<void>;
  createPoll: (
    conversationId: string,
    question: string,
    options: string[],
    allowMultiple: boolean,
  ) => Promise<void>;
  votePoll: (pollId: string, optionId: string) => Promise<void>;

  setChatReadReceiptMode: (
    conversationId: string,
    mode: ChatReadReceiptMode,
  ) => Promise<void>;
  setGlobalReadReceiptMode: (mode: DefaultReadReceiptMode) => Promise<void>;
  updateProfile: (patch: {
    displayName?: string;
    handle?: string;
    email?: string;
    phoneNumber?: string | null;
    bio?: string;
    gender?: '' | 'male' | 'female' | 'other';
    accountType?: 'personal' | 'business';
    website?: string;
    avatarUrl?: string | null;
    roleTitle?: string;
    avatarColor?: string;
  }) => Promise<{ ok: boolean; error?: string; profile?: ProfileDTO }>;
  togglePinConversation: (conversationId: string, pinned: boolean) => Promise<void>;
  toggleMuteConversation: (conversationId: string, muted: boolean) => Promise<void>;
  toggleArchiveConversation: (conversationId: string, archived: boolean) => Promise<void>;
  updateAppearance: (
    conversationId: string,
    patch: { themeColor?: ThemeColorKey; quickEmoji?: string },
  ) => Promise<void>;
  createConversation: (payload: {
    name: string;
    type: 'direct' | 'group' | 'channel';
    folderKey: string;
    memberIds: string[];
  }) => Promise<void>;

  startCall: (conversationId: string, mode: 'voice' | 'video') => Promise<void>;
  endCall: () => void;
  markNotificationsRead: () => void;
  emitTyping: (conversationId: string, isTyping: boolean) => void;
  disconnectSocket: () => void;
}

// Singleton socket + in-memory session token kept outside Zustand & NEVER persisted to localStorage
let socketInstance: Socket | null = null;
let socketBoundKey: string | null = null;
let memorySessionToken: string | null = null;
const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();

const STORED_USER_KEY = 'nexuschat_active_user_id';
const AUTH_SESSION_KEY = 'atline_auth_session_v1';
const SAVED_ACCOUNTS_KEY = 'atline_accounts_v1';
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL as string | undefined)?.replace(/\/$/, '') ?? '';

const SEED_DEMO_IDS = new Set([
  'user-elena',
  'user-marcus',
  'user-priya',
  'user-daniel',
  'user-sofia',
]);

interface StoredAuthSession {
  mode: AuthMode;
  startedConvIds: string[];
  activeEmail?: string;
}

function readAuthSession(): StoredAuthSession {
  try {
    const raw = window.localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return { mode: 'login', startedConvIds: [] };
    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (parsed.mode === 'demo' || parsed.mode === 'new-user') {
      return {
        mode: parsed.mode,
        startedConvIds: [],
        activeEmail: typeof parsed.activeEmail === 'string' ? parsed.activeEmail : undefined,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { mode: 'login', startedConvIds: [] };
}

function saveAuthSession(session: StoredAuthSession) {
  try {
    window.localStorage.setItem(
      AUTH_SESSION_KEY,
      JSON.stringify({ mode: session.mode, startedConvIds: [], activeEmail: session.activeEmail }),
    );
  } catch {
    // ignore storage errors
  }
}

function readSavedAccounts(): SavedAccount[] {
  try {
    const raw = window.localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Never keep legacy passcode hashes in localStorage
    return (parsed as SavedAccount[]).map((a) => ({
      id: a.id,
      email: a.email,
      handle: a.handle,
      displayName: a.displayName,
      accountType: a.accountType,
      phoneNumber: a.phoneNumber,
      website: a.website,
      roleTitle: a.roleTitle,
      userId: a.userId,
      authMode: a.authMode,
      startedConvIds: [],
      lastUsedAt: a.lastUsedAt,
    }));
  } catch {
    return [];
  }
}

function writeSavedAccounts(accounts: SavedAccount[]) {
  try {
    window.localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage errors
  }
}

function rememberAccountHint(profile: ProfileDTO) {
  const hint: SavedAccount = {
    id: profile.id,
    email: profile.email,
    handle: profile.handle,
    displayName: profile.displayName,
    accountType: profile.accountType === 'business' ? 'business' : 'personal',
    phoneNumber: profile.phoneNumber ?? undefined,
    website: profile.website ?? undefined,
    roleTitle: profile.roleTitle,
    userId: profile.id,
    authMode: 'new-user',
    startedConvIds: [],
    lastUsedAt: new Date().toISOString(),
  };
  const next = [hint, ...readSavedAccounts().filter((a) => a.id !== profile.id && a.handle !== profile.handle)].slice(0, 5);
  writeSavedAccounts(next);
  return next;
}

function readInitialUserId(): string {
  try {
    const saved = window.localStorage.getItem(STORED_USER_KEY);
    if (saved && SEED_DEMO_IDS.has(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'user-elena';
}

async function apiFetch<T>(
  userId: string,
  url: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (memorySessionToken) {
    headers.set('Authorization', `Bearer ${memorySessionToken}`);
  } else {
    const idToken = await getOptionalIdToken();
    if (idToken && userId.startsWith('firebase:')) {
      headers.set('Authorization', `Bearer ${idToken}`);
    } else if (SEED_DEMO_IDS.has(userId) && readAuthSession().mode === 'demo') {
      headers.set('x-nexus-user-id', userId);
    }
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${API_BASE_URL}${url}`, {
    ...init,
    headers,
    credentials: 'include',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error || `Request failed (${res.status})`);
  }
  return json as T;
}

function mergeIncomingMessage(existing: MessageDTO[], incoming: MessageDTO): MessageDTO[] {
  // 1. Reconcile optimistic message by clientMessageId nonce
  if (incoming.clientMessageId) {
    const optIdx = existing.findIndex(
      (m) => m.clientMessageId === incoming.clientMessageId || m.id === incoming.id,
    );
    if (optIdx !== -1) {
      const next = [...existing];
      next[optIdx] = { ...incoming, optimistic: false, failed: false };
      return next;
    }
  }
  // 2. Idempotent check by authoritative server id
  const idx = existing.findIndex((m) => m.id === incoming.id);
  if (idx !== -1) {
    const next = [...existing];
    next[idx] = { ...incoming, optimistic: false, failed: false };
    return next;
  }
  return [...existing, incoming];
}

export const useChatStore = create<ChatStore>((set, get) => {
  const connectSocket = (userId: string) => {
    const isDemo = get().authMode === 'demo' && SEED_DEMO_IDS.has(userId);
    const bindKey = isDemo ? `demo:${userId}` : `token:${memorySessionToken ?? userId}`;
    if (socketInstance && socketBoundKey === bindKey) {
      return;
    }
    if (socketInstance) {
      socketInstance.removeAllListeners();
      socketInstance.disconnect();
      socketInstance = null;
    }
    socketBoundKey = bindKey;

    const socket = io(SOCKET_URL || undefined, {
      auth: isDemo ? { userId } : { token: memorySessionToken ?? undefined },
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 8000,
      randomizationFactor: 0.4, // jitter prevents reconnection storms
    });
    socketInstance = socket;

    socket.on('connect', () => {
      set({ connectionState: 'connected' });
      const activeId = get().activeConversationId;
      if (activeId) {
        socket.emit('room:join', activeId);
        // Delta sync after reconnect
        void apiFetch<{ messages: MessageDTO[] }>(
          get().activeUserId,
          `/api/conversations/${activeId}/messages?limit=30`,
        )
          .then((res) => {
            set((state) => {
              const cur = state.messagesByConv[activeId];
              if (!cur) return state;
              let merged = [...cur.items];
              for (const m of res.messages) {
                merged = mergeIncomingMessage(merged, m);
              }
              merged.sort(
                (a, b) =>
                  new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
              );
              return {
                messagesByConv: {
                  ...state.messagesByConv,
                  [activeId]: { ...cur, items: merged },
                },
              };
            });
          })
          .catch(() => {});
      }
    });

    socket.on('disconnect', () => {
      set({ connectionState: 'disconnected' });
    });

    socket.io.on('reconnect_attempt', () => {
      set({ connectionState: 'reconnecting' });
    });

    socket.on('message:created', (msg: MessageDTO) => {
      set((state) => {
        const cur = state.messagesByConv[msg.conversationId];
        const nextItems = cur
          ? mergeIncomingMessage(cur.items, msg)
          : [msg];

        const nextNotifs = [...state.notifications];
        if (msg.senderId !== state.activeUserId && msg.conversationId !== state.activeConversationId) {
          const conv = state.conversations.find((c) => c.id === msg.conversationId);
          nextNotifs.unshift({
            id: `nt-${msg.id}`,
            kind: msg.type === 'poll' ? 'poll' : 'message',
            conversationId: msg.conversationId,
            conversationName: conv?.name ?? 'Conversation',
            actorName: msg.senderName,
            summary:
              msg.type === 'poll'
                ? `Started a poll: ${msg.content}`
                : msg.content || `Sent a ${msg.type}`,
            createdAt: msg.createdAt,
            read: false,
          });
        }

        return {
          messagesByConv: {
            ...state.messagesByConv,
            [msg.conversationId]: {
              items: nextItems,
              nextCursor: cur?.nextCursor ?? null,
              hasMore: cur?.hasMore ?? false,
              loading: false,
              loadingMore: false,
            },
          },
          notifications: nextNotifs.slice(0, 30),
        };
      });

      // Auto-mark read if this conversation is currently open and active
      if (
        msg.conversationId === get().activeConversationId &&
        msg.senderId !== get().activeUserId
      ) {
        void apiFetch(
          get().activeUserId,
          `/api/conversations/${msg.conversationId}/read`,
          { method: 'POST' },
        ).catch(() => {});
      }

      if (msg.attachments && msg.attachments.length > 0) {
        void get().loadSharedMedia(msg.conversationId);
      }
    });

    socket.on('message:updated', (msg: MessageDTO) => {
      set((state) => {
        const cur = state.messagesByConv[msg.conversationId];
        if (!cur) return state;
        return {
          messagesByConv: {
            ...state.messagesByConv,
            [msg.conversationId]: {
              ...cur,
              items: mergeIncomingMessage(cur.items, msg),
            },
          },
        };
      });
    });

    socket.on('conversation:updated', (updated: ConversationSummaryDTO) => {
      set((state) => {
        const idx = state.conversations.findIndex((c) => c.id === updated.id);
        const nextConvs = [...state.conversations];
        if (idx !== -1) {
          nextConvs[idx] = updated;
        } else {
          nextConvs.unshift(updated);
        }
        nextConvs.sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        );
        return { conversations: nextConvs };
      });
    });

    socket.on(
      'receipts:bulk_updated',
      (payload: {
        conversationId: string;
        updates: Array<{ messageId: string; readReceipt: ReadReceiptSummaryDTO }>;
      }) => {
        set((state) => {
          const cur = state.messagesByConv[payload.conversationId];
          if (!cur) return state;
          const map = new Map(payload.updates.map((u) => [u.messageId, u.readReceipt]));
          return {
            messagesByConv: {
              ...state.messagesByConv,
              [payload.conversationId]: {
                ...cur,
                items: cur.items.map((m) =>
                  map.has(m.id) ? { ...m, readReceipt: map.get(m.id)! } : m,
                ),
              },
            },
          };
        });
      },
    );

    socket.on(
      'typing:updated',
      (payload: {
        conversationId: string;
        userId: string;
        displayName: string;
        isTyping: boolean;
      }) => {
        if (payload.userId === get().activeUserId) return;
        const timerKey = `${payload.conversationId}:${payload.userId}`;
        const existingTimer = typingTimers.get(timerKey);
        if (existingTimer) clearTimeout(existingTimer);

        set((state) => {
          const curList = state.typingByConv[payload.conversationId] ?? [];
          const filtered = curList.filter((u) => u.userId !== payload.userId);
          if (payload.isTyping) {
            filtered.push({
              userId: payload.userId,
              displayName: payload.displayName,
            });
          }
          return {
            typingByConv: {
              ...state.typingByConv,
              [payload.conversationId]: filtered,
            },
          };
        });

        if (payload.isTyping) {
          const t = setTimeout(() => {
            set((state) => ({
              typingByConv: {
                ...state.typingByConv,
                [payload.conversationId]: (
                  state.typingByConv[payload.conversationId] ?? []
                ).filter((u) => u.userId !== payload.userId),
              },
            }));
          }, 4000);
          typingTimers.set(timerKey, t);
        }
      },
    );

    socket.on(
      'presence:updated',
      (pres: { userId: string; status: 'online' | 'away' | 'offline'; lastSeen: string }) => {
        set((state) => ({
          profiles: state.profiles.map((p) =>
            p.id === pres.userId ? { ...p, status: pres.status, lastSeen: pres.lastSeen } : p,
          ),
          conversations: state.conversations.map((c) => {
            const participants = c.participants.map((part) => {
              if (part.userId !== pres.userId) return part;
              // Privacy-bundle check: never reveal live online/lastSeen when suppressed!
              if (!part.canRevealReadStatusToMe) return part;
              return { ...part, status: pres.status, lastSeen: pres.lastSeen };
            });
            return {
              ...c,
              participants,
              onlineCount: participants.filter(
                (p) => p.status === 'online' && p.userId !== state.activeUserId,
              ).length,
            };
          }),
        }));
      },
    );
  };

  return {
    activeUserId: readInitialUserId(),
    me: null,
    profiles: [],
    folders: [],
    conversations: [],
    activeConversationId: null,
    messagesByConv: {},
    mediaByConv: {},
    typingByConv: {},
    bookmarks: [],
    calls: [],
    notifications: [
      {
        id: 'nt-seed-poll',
        kind: 'poll',
        conversationId: 'conv-marketing-hub',
        conversationName: 'Marketing & Growth Team',
        actorName: 'Priya Nair',
        summary: 'Active poll: Are you satisfied with the new Q1 onboarding flow?',
        createdAt: new Date(Date.now() - 45 * 60_000).toISOString(),
        read: false,
      },
      {
        id: 'nt-seed-privacy',
        kind: 'receipt_privacy',
        conversationId: 'conv-dm-daniel',
        conversationName: 'Daniel Brooks',
        actorName: 'Privacy Policy',
        summary: 'Mutual Off is active — read receipts & typing are suppressed in this chat.',
        createdAt: new Date(Date.now() - 31 * 60_000).toISOString(),
        read: false,
      },
    ],
    messageRequests: readAuthSession().mode === 'demo' ? INITIAL_REQUESTS : [],

    authMode: readAuthSession().mode === 'demo' ? 'demo' : 'login',
    authChecking: true,
    userStartedConvIds: [],
    savedAccounts: readSavedAccounts(),

    railTab: 'home',
    showArchived: false,
    searchQuery: '',
    inChatSearchOpen: false,
    inChatSearchQuery: '',
    rightPanelOpen: true,

    settingsOpen: false,
    authModalOpen: false,
    chatDrawerOpen: true,
    mobileNavOpen: false,
    newChatOpen: false,
    pollModalOpen: false,
    inviteModalOpen: false,
    activeCall: null,
    lightboxMedia: null,
    viewingProfileUserId: null,
    stickers: [],
    toast: null,

    bootstrapped: false,
    bootstrapping: false,
    connectionState: 'disconnected',
    replyingTo: null,

    setRailTab: (railTab) => set({ railTab, mobileNavOpen: false }),
    setShowArchived: (showArchived) => set({ showArchived }),
    setSearchQuery: (searchQuery) => set({ searchQuery }),
    setInChatSearchOpen: (inChatSearchOpen) =>
      set((s) => ({
        inChatSearchOpen,
        inChatSearchQuery: inChatSearchOpen ? s.inChatSearchQuery : '',
      })),
    setInChatSearchQuery: (inChatSearchQuery) => set({ inChatSearchQuery }),
    setRightPanelOpen: (rightPanelOpen) => set({ rightPanelOpen }),
    setSettingsOpen: (settingsOpen) => set({ settingsOpen, mobileNavOpen: false }),
    setAuthModalOpen: (authModalOpen) => set({ authModalOpen, mobileNavOpen: false }),
    setChatDrawerOpen: (chatDrawerOpen) => set({ chatDrawerOpen }),
    setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
    setNewChatOpen: (newChatOpen) => set({ newChatOpen, mobileNavOpen: false }),
    setPollModalOpen: (pollModalOpen) => set({ pollModalOpen }),
    setInviteModalOpen: (inviteModalOpen) => set({ inviteModalOpen }),
    setLightboxMedia: (lightboxMedia) => set({ lightboxMedia }),
    setReplyingTo: (replyingTo) => set({ replyingTo }),
    acceptMessageRequest: async (req) => {
      set((s) => ({
        messageRequests: s.messageRequests.filter((r) => r.id !== req.id),
      }));
      await get().createConversation({
        name: req.senderName,
        type: 'direct',
        folderKey: req.isBusiness ? 'Support' : 'Channels',
        memberIds: [],
      });
      get().showToast(`Accepted message request from @${req.handle}`, 'success');
    },
    declineMessageRequest: (req) => {
      set((s) => ({
        messageRequests: s.messageRequests.filter((r) => r.id !== req.id),
      }));
      get().showToast(`Declined request from @${req.handle}`, 'info');
    },
    completeLoginAsNewUser: async (payload) => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            email: payload.email.trim().toLowerCase(),
            handle: payload.handle.trim().toLowerCase().replace(/^@+/, ''),
            displayName: payload.displayName.trim(),
            passcode: payload.passcode ?? '',
            accountType: payload.accountType,
            phoneNumber: payload.phoneNumber?.trim() || undefined,
            website: payload.website?.trim() || undefined,
            bio: payload.bio?.trim() || undefined,
            gender: payload.gender ?? '',
            avatarUrl: payload.avatarUrl || undefined,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: json?.error || 'Could not create account.' };
        }
        const { token, profile } = json as { token: string; profile: ProfileDTO };
        memorySessionToken = token;
        saveAuthSession({ mode: 'new-user', startedConvIds: [], activeEmail: profile.email });
        const nextAccounts = rememberAccountHint(profile);
        set({
          authMode: 'new-user',
          authChecking: false,
          activeUserId: profile.id,
          me: profile,
          profiles: [profile],
          conversations: [],
          messagesByConv: {},
          mediaByConv: {},
          typingByConv: {},
          notifications: [],
          userStartedConvIds: [],
          savedAccounts: nextAccounts,
          messageRequests: [],
          activeConversationId: null,
          chatDrawerOpen: false,
          railTab: 'home',
        });
        await get().bootstrap(profile.id);
        get().showToast(`Welcome to Atline, @${profile.handle}`, 'success');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: (err as Error).message || 'Network error while creating account.' };
      }
    },
    loginWithPasscode: async (identifier, passcode) => {
      const rawId = identifier.trim();
      if (!rawId) {
        return { ok: false, error: 'Enter your @handle, email, or phone number.' };
      }
      if (!passcode.trim()) {
        return { ok: false, error: 'Enter your passcode.' };
      }
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ identifier: rawId, passcode }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: json?.error || 'Incorrect credentials.' };
        }
        const { token, profile } = json as { token: string; profile: ProfileDTO };
        memorySessionToken = token;
        saveAuthSession({ mode: 'new-user', startedConvIds: [], activeEmail: profile.email });
        const nextAccounts = rememberAccountHint(profile);
        set({
          authMode: 'new-user',
          authChecking: false,
          activeUserId: profile.id,
          me: profile,
          messagesByConv: {},
          mediaByConv: {},
          typingByConv: {},
          notifications: [],
          userStartedConvIds: [],
          savedAccounts: nextAccounts,
          messageRequests: [],
          activeConversationId: null,
          chatDrawerOpen: false,
          railTab: 'home',
        });
        await get().bootstrap(profile.id);
        get().showToast(`Welcome back, @${profile.handle}`, 'success');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: (err as Error).message || 'Could not reach server.' };
      }
    },
    requestLoginCode: async (identifier) => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/code/request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ identifier: identifier.trim() }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: json?.error || 'Could not send login code.' };
        }
        return {
          ok: true,
          channel: json.channel as 'email' | 'phone',
          maskedTarget: json.maskedTarget as string,
          demoCode: json.demoCode as string,
        };
      } catch (err) {
        return { ok: false, error: (err as Error).message || 'Could not reach server.' };
      }
    },
    verifyLoginCode: async (identifier, code) => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/code/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ identifier: identifier.trim(), code: code.trim() }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: json?.error || 'Invalid login code.' };
        }
        const { token, profile } = json as { token: string; profile: ProfileDTO };
        memorySessionToken = token;
        saveAuthSession({ mode: 'new-user', startedConvIds: [], activeEmail: profile.email });
        const nextAccounts = rememberAccountHint(profile);
        set({
          authMode: 'new-user',
          authChecking: false,
          activeUserId: profile.id,
          me: profile,
          messagesByConv: {},
          mediaByConv: {},
          typingByConv: {},
          notifications: [],
          userStartedConvIds: [],
          savedAccounts: nextAccounts,
          messageRequests: [],
          activeConversationId: null,
          chatDrawerOpen: false,
          railTab: 'home',
        });
        await get().bootstrap(profile.id);
        get().showToast(`Welcome back, @${profile.handle}`, 'success');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: (err as Error).message || 'Could not verify code.' };
      }
    },
    enterGoogleSession: async (firebaseIdToken) => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/sync`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${firebaseIdToken}` },
          credentials: 'include',
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: json?.error || 'Google sign-in failed.' };
        }
        const { token, profile } = json as { token: string; profile: ProfileDTO };
        memorySessionToken = token;
        saveAuthSession({ mode: 'new-user', startedConvIds: [], activeEmail: profile.email });
        const nextAccounts = rememberAccountHint(profile);
        set({
          authMode: 'new-user',
          authChecking: false,
          activeUserId: profile.id,
          me: profile,
          messagesByConv: {},
          mediaByConv: {},
          typingByConv: {},
          notifications: [],
          savedAccounts: nextAccounts,
          messageRequests: [],
          activeConversationId: null,
          chatDrawerOpen: false,
          railTab: 'home',
        });
        await get().bootstrap(profile.id);
        get().showToast(`Signed in as @${profile.handle}`, 'success');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: (err as Error).message || 'Could not complete Google sign-in.' };
      }
    },
    restoreSession: async () => {
      const saved = readAuthSession();
      if (saved.mode === 'demo') {
        set({ authMode: 'demo', authChecking: false });
        await get().bootstrap(readInitialUserId());
        return;
      }
      set({ authChecking: true });
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
          credentials: 'include',
        });
        if (!res.ok) {
          saveAuthSession({ mode: 'login', startedConvIds: [] });
          set({ authMode: 'login', authChecking: false, bootstrapped: false });
          return;
        }
        const data = (await res.json()) as { token?: string; profile: ProfileDTO };
        if (data.token) memorySessionToken = data.token;
        set({
          authMode: 'new-user',
          authChecking: false,
          activeUserId: data.profile.id,
          me: data.profile,
          savedAccounts: rememberAccountHint(data.profile),
          notifications: [],
          messageRequests: [],
        });
        await get().bootstrap(data.profile.id);
      } catch {
        // Silently stay on login screen if backend is waking up or unreachable
        set({ authMode: 'login', authChecking: false, bootstrapped: false });
      }
    },
    searchUsers: async (query) => {
      try {
        const res = await apiFetch<{ users: PublicUserSearchDTO[] }>(
          get().activeUserId,
          `/api/users/search?q=${encodeURIComponent(query)}`,
        );
        return res.users;
      } catch {
        return [];
      }
    },
    checkHandleAvailability: async (handle) => {
      const headers: Record<string, string> = {};
      if (memorySessionToken) headers.Authorization = `Bearer ${memorySessionToken}`;
      const res = await fetch(
        `${API_BASE_URL}/api/handles/check?handle=${encodeURIComponent(handle)}`,
        { credentials: 'include', headers },
      );
      if (!res.ok) {
        return { normalized: handle, available: true, suggestions: [] };
      }
      return (await res.json()) as {
        normalized: string;
        available: boolean;
        reason?: string;
        suggestions: string[];
      };
    },
    fetchPublicProfile: async (userId) => {
      try {
        const res = await apiFetch<{ profile: PublicProfileFullDTO }>(
          get().activeUserId,
          `/api/users/${encodeURIComponent(userId)}/profile`,
        );
        return res.profile;
      } catch {
        return null;
      }
    },
    followUser: async (userId) => {
      try {
        const res = await apiFetch<{ profile: PublicProfileFullDTO }>(
          get().activeUserId,
          `/api/users/${encodeURIComponent(userId)}/follow`,
          { method: 'POST' },
        );
        return res.profile;
      } catch (err) {
        get().showToast((err as Error).message || 'Could not follow user.', 'error');
        return null;
      }
    },
    unfollowUser: async (userId) => {
      try {
        const res = await apiFetch<{ profile: PublicProfileFullDTO }>(
          get().activeUserId,
          `/api/users/${encodeURIComponent(userId)}/follow`,
          { method: 'DELETE' },
        );
        return res.profile;
      } catch (err) {
        get().showToast((err as Error).message || 'Could not unfollow user.', 'error');
        return null;
      }
    },
    setViewingProfileUserId: (viewingProfileUserId) => set({ viewingProfileUserId }),
    loadStickers: async () => {
      try {
        const res = await apiFetch<{ stickers: StickerDTO[] }>(get().activeUserId, '/api/stickers');
        set({ stickers: res.stickers });
      } catch {
        // ignore if unavailable
      }
    },
    saveSticker: async (sticker) => {
      try {
        const res = await apiFetch<{ sticker: StickerDTO }>(get().activeUserId, '/api/stickers', {
          method: 'POST',
          body: JSON.stringify(sticker),
        });
        set((s) => ({
          stickers: s.stickers.some((st) => st.id === res.sticker.id)
            ? s.stickers
            : [res.sticker, ...s.stickers],
        }));
        get().showToast(`Saved "${res.sticker.label}" to your stickers`, 'success');
        return true;
      } catch (err) {
        get().showToast((err as Error).message || 'Could not save sticker.', 'error');
        return false;
      }
    },
    deleteSticker: async (stickerId) => {
      try {
        await apiFetch(get().activeUserId, `/api/stickers/${encodeURIComponent(stickerId)}`, {
          method: 'DELETE',
        });
        set((s) => ({ stickers: s.stickers.filter((st) => st.id !== stickerId) }));
        get().showToast('Sticker deleted', 'info');
      } catch (err) {
        get().showToast((err as Error).message || 'Could not delete sticker.', 'error');
      }
    },
    deleteAccount: async () => {
      try {
        await apiFetch(get().activeUserId, '/api/me/account', { method: 'DELETE' });
        memorySessionToken = null;
        get().disconnectSocket();
        saveAuthSession({ mode: 'login', startedConvIds: [] });
        set({
          authMode: 'login',
          authChecking: false,
          bootstrapped: false,
          me: null,
          profiles: [],
          conversations: [],
          messagesByConv: {},
          mediaByConv: {},
          typingByConv: {},
          stickers: [],
          userStartedConvIds: [],
          activeConversationId: null,
          viewingProfileUserId: null,
          settingsOpen: false,
          authModalOpen: false,
          mobileNavOpen: false,
          activeCall: null,
          chatDrawerOpen: false,
          railTab: 'home',
        });
        get().showToast('Your account has been permanently deleted.', 'info');
        return { ok: true };
      } catch (err) {
        const msg = (err as Error).message || 'Could not delete account.';
        get().showToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    enterDemoWorkspace: () => {
      memorySessionToken = null;
      const demoId = readInitialUserId();
      saveAuthSession({ mode: 'demo', startedConvIds: [] });
      set({
        authMode: 'demo',
        authChecking: false,
        activeUserId: demoId,
        userStartedConvIds: [],
        messageRequests: INITIAL_REQUESTS,
        messagesByConv: {},
        mediaByConv: {},
        typingByConv: {},
        activeConversationId: null,
        chatDrawerOpen: true,
        railTab: 'home',
      });
      void get().bootstrap(demoId);
    },
    signOut: () => {
      void fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: memorySessionToken ? { Authorization: `Bearer ${memorySessionToken}` } : {},
      }).catch(() => {});
      memorySessionToken = null;
      get().disconnectSocket();
      saveAuthSession({ mode: 'login', startedConvIds: [] });
      set({
        authMode: 'login',
        authChecking: false,
        bootstrapped: false,
        me: null,
        profiles: [],
        conversations: [],
        messagesByConv: {},
        mediaByConv: {},
        typingByConv: {},
        userStartedConvIds: [],
        activeConversationId: null,
        settingsOpen: false,
        authModalOpen: false,
        mobileNavOpen: false,
        activeCall: null,
        viewingProfileUserId: null,
        stickers: [],
        chatDrawerOpen: false,
        railTab: 'home',
      });
    },
    showToast: (message, kind = 'info') => {
      set({ toast: { message, kind } });
      setTimeout(() => {
        if (get().toast?.message === message) set({ toast: null });
      }, 3200);
    },
    dismissToast: () => set({ toast: null }),

    bootstrap: async (userIdOverride) => {
      const targetUserId = userIdOverride ?? get().activeUserId;
      set({ bootstrapping: true });
      try {
        const data = await apiFetch<{
          me: ProfileDTO;
          profiles: ProfileDTO[];
          folders: FolderDTO[];
          conversations: ConversationSummaryDTO[];
          bookmarks: BookmarkItemDTO[];
          calls: CallLogDTO[];
        }>(targetUserId, '/api/bootstrap');

        // Privacy-first startup: never auto-open the last conversation on boot.
        // Preserve activeConversationId only if the user already opened one in this live tab.
        const session = get();
        const stillValidActive =
          session.bootstrapped &&
          session.activeConversationId &&
          data.conversations.some((c) => c.id === session.activeConversationId)
            ? session.activeConversationId
            : null;

        set({
          activeUserId: data.me.id,
          me: data.me,
          profiles: data.profiles,
          folders: data.folders,
          conversations: data.conversations,
          bookmarks: data.bookmarks,
          calls: data.calls,
          activeConversationId: stillValidActive,
          chatDrawerOpen: Boolean(stillValidActive),
          bootstrapped: true,
          bootstrapping: false,
        });

        connectSocket(data.me.id);
        void get().loadStickers();

        if (stillValidActive) {
          await get().selectConversation(stillValidActive);
        }
      } catch (err) {
        set({ bootstrapping: false });
        if (get().authMode !== 'login') {
          get().showToast((err as Error).message, 'error');
        }
      }
    },

    switchUser: async (userId) => {
      try {
        window.localStorage.setItem(STORED_USER_KEY, userId);
      } catch {
        // ignore
      }
      set({
        messagesByConv: {},
        mediaByConv: {},
        typingByConv: {},
        replyingTo: null,
        activeConversationId: null,
      });
      await get().bootstrap(userId);
      const switched = get().profiles.find((p) => p.id === userId);
      if (switched) {
        get().showToast(`Switched active account to ${switched.displayName}`, 'success');
      }
    },

    selectConversation: async (conversationId) => {
      const prevId = get().activeConversationId;
      if (socketInstance && prevId && prevId !== conversationId) {
        socketInstance.emit('room:leave', prevId);
      }
      if (socketInstance) {
        socketInstance.emit('room:join', conversationId);
      }

      set((s) => {
        const nextStarted =
          s.authMode === 'new-user' && !s.userStartedConvIds.includes(conversationId)
            ? [conversationId, ...s.userStartedConvIds]
            : s.userStartedConvIds;
        if (s.authMode === 'new-user' && nextStarted !== s.userStartedConvIds) {
          const session = readAuthSession();
          saveAuthSession({
            mode: 'new-user',
            startedConvIds: nextStarted,
            activeEmail: session.activeEmail,
          });
          if (session.activeEmail) {
            const updatedAccounts = s.savedAccounts.map((a) =>
              a.email === session.activeEmail ? { ...a, startedConvIds: nextStarted } : a,
            );
            writeSavedAccounts(updatedAccounts);
            return {
              activeConversationId: conversationId,
              userStartedConvIds: nextStarted,
              savedAccounts: updatedAccounts,
              chatDrawerOpen: true,
              replyingTo: null,
              inChatSearchOpen: false,
              inChatSearchQuery: '',
            };
          }
        }
        return {
          activeConversationId: conversationId,
          userStartedConvIds: nextStarted,
          chatDrawerOpen: true,
          replyingTo: null,
          inChatSearchOpen: false,
          inChatSearchQuery: '',
        };
      });

      const userId = get().activeUserId;
      set((s) => ({
        messagesByConv: {
          ...s.messagesByConv,
          [conversationId]: s.messagesByConv[conversationId] ?? {
            items: [],
            nextCursor: null,
            hasMore: false,
            loading: true,
            loadingMore: false,
          },
        },
      }));

      try {
        const [page] = await Promise.all([
          apiFetch<{ messages: MessageDTO[]; nextCursor: string | null; hasMore: boolean }>(
            userId,
            `/api/conversations/${conversationId}/messages?limit=25`,
          ),
          get().loadSharedMedia(conversationId),
        ]);
        set((s) => ({
          messagesByConv: {
            ...s.messagesByConv,
            [conversationId]: {
              items: page.messages,
              nextCursor: page.nextCursor,
              hasMore: page.hasMore,
              loading: false,
              loadingMore: false,
            },
          },
        }));

        // Mark read authoritatively (server checks Local Read Receipt mode before emitting!)
        await apiFetch(userId, `/api/conversations/${conversationId}/read`, {
          method: 'POST',
        }).catch(() => {});
      } catch (err) {
        set((s) => ({
          messagesByConv: {
            ...s.messagesByConv,
            [conversationId]: {
              ...(s.messagesByConv[conversationId] ?? {
                items: [],
                nextCursor: null,
                hasMore: false,
              }),
              loading: false,
              loadingMore: false,
            },
          },
        }));
        get().showToast((err as Error).message, 'error');
      }
    },

    loadOlderMessages: async (conversationId) => {
      const cur = get().messagesByConv[conversationId];
      if (!cur || !cur.hasMore || cur.loadingMore || !cur.nextCursor) return;

      set((s) => ({
        messagesByConv: {
          ...s.messagesByConv,
          [conversationId]: { ...cur, loadingMore: true },
        },
      }));

      try {
        const page = await apiFetch<{
          messages: MessageDTO[];
          nextCursor: string | null;
          hasMore: boolean;
        }>(
          get().activeUserId,
          `/api/conversations/${conversationId}/messages?cursor=${encodeURIComponent(cur.nextCursor)}&limit=25`,
        );

        set((s) => {
          const existing = s.messagesByConv[conversationId];
          const seen = new Set(existing.items.map((m) => m.id));
          const older = page.messages.filter((m) => !seen.has(m.id));
          return {
            messagesByConv: {
              ...s.messagesByConv,
              [conversationId]: {
                items: [...older, ...existing.items],
                nextCursor: page.nextCursor,
                hasMore: page.hasMore,
                loading: false,
                loadingMore: false,
              },
            },
          };
        });
      } catch {
        set((s) => ({
          messagesByConv: {
            ...s.messagesByConv,
            [conversationId]: { ...s.messagesByConv[conversationId], loadingMore: false },
          },
        }));
      }
    },

    loadSharedMedia: async (conversationId) => {
      try {
        const res = await apiFetch<{ media: AttachmentDTO[] }>(
          get().activeUserId,
          `/api/conversations/${conversationId}/media`,
        );
        set((s) => ({
          mediaByConv: { ...s.mediaByConv, [conversationId]: res.media },
        }));
      } catch {
        // non-blocking
      }
    },

    toggleFolder: async (folderId) => {
      const target = get().folders.find((f) => f.id === folderId);
      if (!target) return;
      const nextVal = !target.isCollapsed;
      set((s) => ({
        folders: s.folders.map((f) =>
          f.id === folderId ? { ...f, isCollapsed: nextVal } : f,
        ),
      }));
      await apiFetch(get().activeUserId, `/api/folders/${folderId}`, {
        method: 'PATCH',
        body: JSON.stringify({ isCollapsed: nextVal }),
      }).catch(() => {});
    },

    sendMessage: async (conversationId, payload) => {
      const me = get().me;
      const userId = get().activeUserId;
      const replyTarget = get().replyingTo;
      const clientMessageId = `cli-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const optimisticMsg: MessageDTO = {
        id: clientMessageId,
        conversationId,
        senderId: userId,
        senderName: me?.displayName ?? 'You',
        senderAvatarColor: me?.avatarColor ?? '#059669',
        senderRoleTitle: me?.roleTitle ?? '',
        clientMessageId,
        content: payload.content,
        type: payload.type ?? 'text',
        replyToId: replyTarget?.id ?? null,
        replyPreview: replyTarget
          ? {
              id: replyTarget.id,
              senderId: replyTarget.senderId,
              senderName: replyTarget.senderName,
              type: replyTarget.type,
              content: replyTarget.content,
            }
          : null,
        pollId: null,
        poll: null,
        attachments: (payload.attachments ?? []).map((a, idx) => ({
          id: `${clientMessageId}-att-${idx}`,
          messageId: clientMessageId,
          url: a.url,
          fileName: a.fileName,
          mimeType: a.mimeType,
          size: a.size,
          thumbnailUrl: a.mimeType.startsWith('image/') ? a.url : null,
          durationMs: a.durationMs ?? null,
          dateLabel: 'Today',
          createdAt: new Date().toISOString(),
        })),
        reactions: [],
        readReceipt: {
          tickState: 'pending',
          visibleReaders: [],
          anonymousReadCount: 0,
          suppressedByPrivacy: false,
        },
        bookmarked: false,
        editedAt: null,
        deletedAt: null,
        createdAt: new Date().toISOString(),
        optimistic: true,
      };

      // Optimistic insert
      set((s) => {
        const cur = s.messagesByConv[conversationId] ?? {
          items: [],
          nextCursor: null,
          hasMore: false,
          loading: false,
          loadingMore: false,
        };
        return {
          replyingTo: null,
          messagesByConv: {
            ...s.messagesByConv,
            [conversationId]: { ...cur, items: [...cur.items, optimisticMsg] },
          },
        };
      });

      try {
        const res = await apiFetch<{ message: MessageDTO }>(
          userId,
          `/api/conversations/${conversationId}/messages`,
          {
            method: 'POST',
            body: JSON.stringify({
              clientMessageId,
              content: payload.content,
              type: payload.type ?? 'text',
              replyToId: replyTarget?.id ?? null,
              attachments: payload.attachments,
            }),
          },
        );
        // Reconcile optimistic bubble with authoritative server record
        set((s) => {
          const cur = s.messagesByConv[conversationId];
          if (!cur) return s;
          return {
            messagesByConv: {
              ...s.messagesByConv,
              [conversationId]: {
                ...cur,
                items: mergeIncomingMessage(cur.items, res.message),
              },
            },
          };
        });
      } catch (err) {
        // Mark failed for retry / rollback UX
        set((s) => {
          const cur = s.messagesByConv[conversationId];
          if (!cur) return s;
          return {
            messagesByConv: {
              ...s.messagesByConv,
              [conversationId]: {
                ...cur,
                items: cur.items.map((m) =>
                  m.clientMessageId === clientMessageId
                    ? { ...m, optimistic: false, failed: true }
                    : m,
                ),
              },
            },
          };
        });
        get().showToast((err as Error).message || 'Message failed to send', 'error');
      }
    },

    retryMessage: async (conversationId, clientMessageId) => {
      const cur = get().messagesByConv[conversationId];
      const target = cur?.items.find((m) => m.clientMessageId === clientMessageId);
      if (!target) return;
      set((s) => ({
        messagesByConv: {
          ...s.messagesByConv,
          [conversationId]: {
            ...cur,
            items: cur.items.filter((m) => m.clientMessageId !== clientMessageId),
          },
        },
      }));
      await get().sendMessage(conversationId, {
        content: target.content,
        type: target.type === 'poll' ? 'text' : target.type,
        attachments: target.attachments.map((a) => ({
          url: a.url,
          fileName: a.fileName,
          mimeType: a.mimeType,
          size: a.size,
          durationMs: a.durationMs ?? undefined,
        })),
      });
    },

    editMessage: async (messageId, content) => {
      try {
        await apiFetch(get().activeUserId, `/api/messages/${messageId}`, {
          method: 'PATCH',
          body: JSON.stringify({ content }),
        });
      } catch (err) {
        get().showToast((err as Error).message, 'error');
      }
    },

    deleteMessage: async (messageId) => {
      try {
        await apiFetch(get().activeUserId, `/api/messages/${messageId}`, {
          method: 'DELETE',
        });
      } catch (err) {
        get().showToast((err as Error).message, 'error');
      }
    },

    toggleBookmark: async (messageId) => {
      try {
        const res = await apiFetch<{ bookmarked: boolean; message: MessageDTO }>(
          get().activeUserId,
          `/api/messages/${messageId}/bookmark`,
          { method: 'POST' },
        );
        set((s) => {
          const cid = res.message.conversationId;
          const cur = s.messagesByConv[cid];
          return {
            messagesByConv: cur
              ? {
                  ...s.messagesByConv,
                  [cid]: {
                    ...cur,
                    items: mergeIncomingMessage(cur.items, res.message),
                  },
                }
              : s.messagesByConv,
          };
        });
        const bmRes = await apiFetch<{ bookmarks: BookmarkItemDTO[] }>(
          get().activeUserId,
          '/api/bookmarks',
        );
        set({ bookmarks: bmRes.bookmarks });
        get().showToast(
          res.bookmarked ? 'Saved to Bookmarks' : 'Removed from Bookmarks',
          'success',
        );
      } catch (err) {
        get().showToast((err as Error).message, 'error');
      }
    },

    toggleReaction: async (messageId, emoji) => {
      try {
        await apiFetch(get().activeUserId, `/api/messages/${messageId}/reactions`, {
          method: 'POST',
          body: JSON.stringify({ emoji }),
        });
      } catch (err) {
        get().showToast((err as Error).message, 'error');
      }
    },

    createPoll: async (conversationId, question, options, allowMultiple) => {
      try {
        const res = await apiFetch<{ message: MessageDTO }>(
          get().activeUserId,
          `/api/conversations/${conversationId}/polls`,
          {
            method: 'POST',
            body: JSON.stringify({
              question,
              options,
              allowMultiple,
              clientMessageId: `poll-${Date.now()}`,
            }),
          },
        );
        set((s) => {
          const cur = s.messagesByConv[conversationId];
          if (!cur) return s;
          return {
            pollModalOpen: false,
            messagesByConv: {
              ...s.messagesByConv,
              [conversationId]: {
                ...cur,
                items: mergeIncomingMessage(cur.items, res.message),
              },
            },
          };
        });
        get().showToast('Poll published to conversation', 'success');
      } catch (err) {
        get().showToast((err as Error).message, 'error');
      }
    },

    votePoll: async (pollId, optionId) => {
      try {
        const res = await apiFetch<{ message: MessageDTO }>(
          get().activeUserId,
          `/api/polls/${pollId}/vote`,
          {
            method: 'POST',
            body: JSON.stringify({ optionId }),
          },
        );
        set((s) => {
          const cid = res.message.conversationId;
          const cur = s.messagesByConv[cid];
          if (!cur) return s;
          return {
            messagesByConv: {
              ...s.messagesByConv,
              [cid]: {
                ...cur,
                items: mergeIncomingMessage(cur.items, res.message),
              },
            },
          };
        });
      } catch (err) {
        get().showToast((err as Error).message, 'error');
      }
    },

    setChatReadReceiptMode: async (conversationId, mode) => {
      // Optimistically update local selector immediately for zero flicker
      set((s) => ({
        conversations: s.conversations.map((c) =>
          c.id === conversationId ? { ...c, myReadReceiptMode: mode } : c,
        ),
      }));
      try {
        await apiFetch(
          get().activeUserId,
          `/api/conversations/${conversationId}/settings`,
          {
            method: 'PATCH',
            body: JSON.stringify({ readReceiptMode: mode }),
          },
        );
        const labelMap: Record<ChatReadReceiptMode, string> = {
          INHERIT: 'Using global default',
          ON_FOR_ALL: 'Read receipts On for everyone',
          OFF_FOR_ALL: 'Read receipts Off for everyone',
          MUTUAL_OFF: 'Mutual Off enabled for this chat',
        };
        get().showToast(labelMap[mode], 'success');
      } catch (err) {
        get().showToast((err as Error).message, 'error');
      }
    },

    setGlobalReadReceiptMode: async (mode) => {
      try {
        await apiFetch(get().activeUserId, '/api/me/read-receipt-default', {
          method: 'PATCH',
          body: JSON.stringify({ mode }),
        });
        set((s) => ({
          me: s.me ? { ...s.me, defaultReadReceiptMode: mode } : s.me,
          profiles: s.profiles.map((p) =>
            p.id === s.activeUserId ? { ...p, defaultReadReceiptMode: mode } : p,
          ),
        }));
        get().showToast(
          `Global read receipt default set to ${mode === 'ON' ? 'On' : 'Off'}`,
          'success',
        );
      } catch (err) {
        get().showToast((err as Error).message, 'error');
      }
    },

    updateProfile: async (patch) => {
      try {
        const res = await apiFetch<{ profile: ProfileDTO }>(
          get().activeUserId,
          '/api/me/profile',
          {
            method: 'PATCH',
            body: JSON.stringify(patch),
          },
        );
        set((s) => ({
          me: s.me ? { ...s.me, ...res.profile } : res.profile,
          profiles: s.profiles.some((p) => p.id === res.profile.id)
            ? s.profiles.map((p) => (p.id === res.profile.id ? { ...p, ...res.profile } : p))
            : [...s.profiles, res.profile],
          savedAccounts: s.authMode === 'new-user' ? rememberAccountHint(res.profile) : s.savedAccounts,
        }));
        get().showToast('Profile saved', 'success');
        return { ok: true, profile: res.profile };
      } catch (err) {
        const msg = (err as Error).message || 'Could not save profile.';
        get().showToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },

    togglePinConversation: async (conversationId, pinned) => {
      await apiFetch(
        get().activeUserId,
        `/api/conversations/${conversationId}/settings`,
        { method: 'PATCH', body: JSON.stringify({ pinned }) },
      ).catch((err) => get().showToast((err as Error).message, 'error'));
    },

    toggleMuteConversation: async (conversationId, muted) => {
      await apiFetch(
        get().activeUserId,
        `/api/conversations/${conversationId}/settings`,
        { method: 'PATCH', body: JSON.stringify({ muted }) },
      ).catch((err) => get().showToast((err as Error).message, 'error'));
    },

    toggleArchiveConversation: async (conversationId, archived) => {
      await apiFetch(
        get().activeUserId,
        `/api/conversations/${conversationId}/settings`,
        { method: 'PATCH', body: JSON.stringify({ archived }) },
      ).catch((err) => get().showToast((err as Error).message, 'error'));
      get().showToast(archived ? 'Chat archived' : 'Chat restored from archive', 'info');
    },

    updateAppearance: async (conversationId, patch) => {
      set((s) => ({
        conversations: s.conversations.map((c) =>
          c.id === conversationId ? { ...c, ...patch } : c,
        ),
      }));
      await apiFetch(
        get().activeUserId,
        `/api/conversations/${conversationId}/appearance`,
        { method: 'PATCH', body: JSON.stringify(patch) },
      ).catch((err) => get().showToast((err as Error).message, 'error'));
    },

    createConversation: async (payload) => {
      try {
        const res = await apiFetch<{ conversation: ConversationSummaryDTO }>(
          get().activeUserId,
          '/api/conversations',
          { method: 'POST', body: JSON.stringify(payload) },
        );
        set((s) => {
          const nextStarted =
            s.authMode === 'new-user' && !s.userStartedConvIds.includes(res.conversation.id)
              ? [res.conversation.id, ...s.userStartedConvIds]
              : s.userStartedConvIds;
          let nextAccounts = s.savedAccounts;
          if (s.authMode === 'new-user') {
            const session = readAuthSession();
            saveAuthSession({
              mode: 'new-user',
              startedConvIds: nextStarted,
              activeEmail: session.activeEmail,
            });
            if (session.activeEmail) {
              nextAccounts = s.savedAccounts.map((a) =>
                a.email === session.activeEmail ? { ...a, startedConvIds: nextStarted } : a,
              );
              writeSavedAccounts(nextAccounts);
            }
          }
          return {
            newChatOpen: false,
            userStartedConvIds: nextStarted,
            savedAccounts: nextAccounts,
            chatDrawerOpen: true,
            conversations: [
              res.conversation,
              ...s.conversations.filter((c) => c.id !== res.conversation.id),
            ],
          };
        });
        await get().selectConversation(res.conversation.id);
        get().showToast(`Started chat with ${res.conversation.name}`, 'success');
      } catch (err) {
        get().showToast((err as Error).message, 'error');
      }
    },

    startCall: async (conversationId, mode) => {
      const conv = get().conversations.find((c) => c.id === conversationId);
      if (!conv) return;
      set({
        activeCall: {
          conversationId,
          conversationName: conv.name,
          avatarColor: conv.avatarColor,
          mode,
          startedAt: Date.now(),
        },
      });
      try {
        const res = await apiFetch<{ call: CallLogDTO }>(
          get().activeUserId,
          `/api/conversations/${conversationId}/calls`,
          { method: 'POST', body: JSON.stringify({ mode }) },
        );
        set((s) => ({ calls: [res.call, ...s.calls] }));
      } catch {
        // non-blocking
      }
    },

    endCall: () => set({ activeCall: null }),

    markNotificationsRead: () =>
      set((s) => ({
        notifications: s.notifications.map((n) => ({ ...n, read: true })),
      })),

    emitTyping: (conversationId, isTyping) => {
      if (socketInstance?.connected) {
        socketInstance.emit('typing:update', { conversationId, isTyping });
      }
    },

    disconnectSocket: () => {
      if (socketInstance) {
        socketInstance.removeAllListeners();
        socketInstance.disconnect();
        socketInstance = null;
        socketBoundKey = null;
      }
    },
  };
});
