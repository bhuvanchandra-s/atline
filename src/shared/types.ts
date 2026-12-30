export type DefaultReadReceiptMode = 'ON' | 'OFF';

export type ChatReadReceiptMode =
  | 'INHERIT'
  | 'ON_FOR_ALL'
  | 'OFF_FOR_ALL'
  | 'MUTUAL_OFF';

export type EffectiveReadReceiptMode =
  | 'ON_FOR_ALL'
  | 'OFF_FOR_ALL'
  | 'MUTUAL_OFF';

export type ConversationType = 'direct' | 'group' | 'channel';
export type MessageType = 'text' | 'image' | 'file' | 'voice' | 'poll';
export type PresenceStatus = 'online' | 'away' | 'offline';
export type ThemeColorKey = 'emerald' | 'ocean' | 'indigo' | 'amber' | 'rose';

export interface ProfileDTO {
  id: string;
  email: string;
  handle: string;
  displayName: string;
  roleTitle: string;
  phoneNumber?: string | null;
  gender?: string;
  accountType?: 'personal' | 'business';
  website?: string;
  isSeededDemo?: boolean;
  avatarUrl: string | null;
  avatarColor: string;
  bio: string;
  defaultReadReceiptMode: DefaultReadReceiptMode;
  status: PresenceStatus;
  lastSeen: string | null; // null if masked by privacy policy
}

export interface PublicUserSearchDTO {
  id: string;
  handle: string;
  displayName: string;
  accountType: 'personal' | 'business';
  bio: string;
  gender: string;
  website: string;
  avatarUrl: string | null;
  avatarColor: string;
  status: PresenceStatus;
  matchedBy?: 'handle' | 'name' | 'email' | 'phone';
}

export interface MutualUserPreviewDTO {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  accountType: 'personal' | 'business';
}

export interface PublicProfileFullDTO extends PublicUserSearchDTO {
  roleTitle: string;
  lastSeen: string | null;
  joinedLabel: string; // e.g. "December 2026" — preserves exact signup metadata privacy
  followersCount: number;
  followingCount: number;
  mutualsCount: number;
  isFollowing: boolean;
  followsYou: boolean;
  mutuals: MutualUserPreviewDTO[];
}

export interface StickerDTO {
  id: string;
  userId: string;
  label: string;
  packId: string;
  imageUrl: string;
  createdAt: string;
}

export type OAuthProviderId = 'github';

export interface OAuthProviderStatus {
  id: OAuthProviderId;
  label: string;
  businessTag?: boolean;
  configured: boolean;
}


export interface FolderDTO {
  id: string;
  userId: string;
  name: string;
  icon: string;
  sortOrder: number;
  isCollapsed: boolean;
}

export interface AttachmentDTO {
  id: string;
  messageId: string;
  url: string;
  fileName: string;
  mimeType: string;
  size: number;
  thumbnailUrl: string | null;
  durationMs: number | null;
  dateLabel: string | null;
  createdAt: string;
}

export interface ReactionSummaryDTO {
  emoji: string;
  count: number;
  userIds: string[];
  reactedByMe: boolean;
}

export interface PollOptionDTO {
  id: string;
  pollId: string;
  text: string;
  sortOrder: number;
  voteCount: number;
  percentage: number;
  votedByMe: boolean;
  voterIds: string[];
}

export interface PollDTO {
  id: string;
  messageId: string;
  question: string;
  allowMultiple: boolean;
  totalVotes: number;
  totalVoters: number;
  options: PollOptionDTO[];
}

export type TickState = 'pending' | 'sent' | 'delivered' | 'read' | 'hidden';

export interface ReadReceiptSummaryDTO {
  tickState: TickState;
  visibleReaders: Array<{ id: string; displayName: string; avatarColor: string; readAt: string }>;
  anonymousReadCount: number; // readers suppressed from revealing names
  suppressedByPrivacy: boolean;
}

export interface ReplyPreviewDTO {
  id: string;
  senderId: string;
  senderName: string;
  type: MessageType;
  content: string;
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatarColor: string;
  senderRoleTitle: string;
  clientMessageId: string | null;
  content: string;
  type: MessageType;
  replyToId: string | null;
  replyPreview: ReplyPreviewDTO | null;
  pollId: string | null;
  poll: PollDTO | null;
  attachments: AttachmentDTO[];
  reactions: ReactionSummaryDTO[];
  readReceipt: ReadReceiptSummaryDTO;
  bookmarked: boolean;
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  // Client-only optimistic state
  optimistic?: boolean;
  failed?: boolean;
}

export interface ConversationParticipantDTO {
  userId: string;
  handle: string;
  displayName: string;
  roleTitle: string;
  avatarColor: string;
  avatarUrl: string | null;
  role: 'owner' | 'admin' | 'member';
  status: PresenceStatus;
  lastSeen: string | null; // masked when privacy hides it
  effectiveReadReceiptMode: EffectiveReadReceiptMode;
  readReceiptMode?: ChatReadReceiptMode; // only exposed for the requesting user
  canRevealReadStatusToMe: boolean;
  lastReadAt: string | null;
}

export interface ConversationSummaryDTO {
  id: string;
  workspaceId: string;
  type: ConversationType;
  name: string;
  description: string;
  avatarUrl: string | null;
  avatarColor: string;
  themeColor: ThemeColorKey;
  quickEmoji: string;
  inviteCode: string;
  folderKey: string;
  folderId: string | null;
  pinned: boolean;
  muted: boolean;
  archived: boolean;
  myReadReceiptMode: ChatReadReceiptMode;
  myEffectiveReadReceiptMode: EffectiveReadReceiptMode;
  counterpartyEffectiveMode: EffectiveReadReceiptMode | null; // for 1-on-1 chats
  receiptsSuppressedInList: boolean; // shows eye-off icon on chat list item
  memberCount: number;
  onlineCount: number;
  unreadCount: number;
  lastMessage: {
    id: string;
    senderId: string;
    senderName: string;
    type: MessageType;
    content: string;
    createdAt: string;
    tickState: TickState;
    deletedAt: string | null;
  } | null;
  updatedAt: string;
  participants: ConversationParticipantDTO[];
}

export interface CallLogDTO {
  id: string;
  conversationId: string;
  conversationName: string;
  conversationAvatarColor: string;
  initiatorId: string;
  initiatorName: string;
  mode: 'voice' | 'video';
  status: 'completed' | 'missed' | 'ongoing';
  durationSec: number;
  createdAt: string;
}

export interface BookmarkItemDTO {
  messageId: string;
  conversationId: string;
  conversationName: string;
  senderName: string;
  senderAvatarColor: string;
  type: MessageType;
  content: string;
  createdAt: string;
}

export interface NotificationItemDTO {
  id: string;
  kind: 'mention' | 'poll' | 'receipt_privacy' | 'message';
  conversationId: string;
  conversationName: string;
  actorName: string;
  summary: string;
  createdAt: string;
  read: boolean;
}

/**
 * Pure policy helper: resolves effective per-chat read receipt mode.
 * Hierarchy: Per-chat override > User global default.
 */
export function resolveEffectiveReadReceiptMode(
  chatOverride: ChatReadReceiptMode,
  globalDefault: DefaultReadReceiptMode,
): EffectiveReadReceiptMode {
  if (chatOverride === 'INHERIT') {
    return globalDefault === 'ON' ? 'ON_FOR_ALL' : 'OFF_FOR_ALL';
  }
  return chatOverride;
}

/**
 * Pure policy helper: checks if a viewer can see a target's typing indicator
 * or live last-seen timestamp in a specific conversation.
 */
export function canShareActivitySignal(
  viewerEffective: EffectiveReadReceiptMode,
  targetEffective: EffectiveReadReceiptMode,
): boolean {
  return viewerEffective === 'ON_FOR_ALL' && targetEffective === 'ON_FOR_ALL';
}

/**
 * Sanitizes URLs to prevent javascript: or unsafe data: links.
 */
export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function extractSafeLinks(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi);
  if (!matches) return [];
  return [...new Set(matches.filter(isSafeHttpUrl))];
}
