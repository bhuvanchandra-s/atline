import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// Enums
export const defaultReadReceiptModeEnum = pgEnum('default_read_receipt_mode', [
  'ON',
  'OFF',
]);

export const chatReadReceiptModeEnum = pgEnum('chat_read_receipt_mode', [
  'INHERIT',
  'ON_FOR_ALL',
  'OFF_FOR_ALL',
  'MUTUAL_OFF',
]);

export const conversationTypeEnum = pgEnum('conversation_type', [
  'direct',
  'group',
  'channel',
]);

export const messageTypeEnum = pgEnum('message_type', [
  'text',
  'image',
  'file',
  'voice',
  'poll',
]);

export const participantRoleEnum = pgEnum('participant_role', [
  'owner',
  'admin',
  'member',
]);

export const presenceStatusEnum = pgEnum('presence_status', [
  'online',
  'away',
  'offline',
]);

// 1. Profiles
export const profiles = pgTable(
  'profiles',
  {
    id: text('id').primaryKey(), // stable UUID or slug for seeded demo users
    firebaseUid: text('firebase_uid').unique(),
    email: text('email').notNull().unique(),
    handle: text('handle').unique(),
    displayName: text('display_name').notNull(),
    roleTitle: text('role_title').notNull().default('Member'),
    phoneNumber: text('phone_number'),
    gender: text('gender').default(''),
    accountType: text('account_type').notNull().default('personal'),
    website: text('website').default(''),
    passcodeHash: text('passcode_hash'),
    isSeededDemo: boolean('is_seeded_demo').notNull().default(false),
    avatarUrl: text('avatar_url'),
    avatarColor: text('avatar_color').notNull().default('#111111'),
    bio: text('bio').default(''),
    defaultReadReceiptMode: defaultReadReceiptModeEnum(
      'default_read_receipt_mode',
    )
      .notNull()
      .default('ON'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('profiles_email_idx').on(t.email),
    index('profiles_handle_idx').on(t.handle),
  ],
);

// 1b. Auth Sessions (opaque SHA-256-hashed bearer tokens persisted in Postgres)
export const authSessions = pgTable('auth_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => profiles.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// 1c. User Stickers (saved & custom created WhatsApp-style stickers per user)
export const userStickers = pgTable(
  'user_stickers',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    label: text('label').notNull().default('Sticker'),
    packId: text('pack_id').notNull().default('custom'),
    imageUrl: text('image_url').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index('user_stickers_user_idx').on(t.userId, t.createdAt)],
);

// 1d. User Follows (Follow/Unfollow & Mutuals graph; cascades cleanly on delete)
export const userFollows = pgTable(
  'user_follows',
  {
    id: serial('id').primaryKey(),
    followerId: text('follower_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    followingId: text('following_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('user_follows_unique_idx').on(t.followerId, t.followingId),
    index('user_follows_following_idx').on(t.followingId),
    index('user_follows_follower_idx').on(t.followerId),
  ],
);


// 2. Workspaces
export const workspaces = pgTable('workspaces', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// 3. Channels (metadata linking workspaces to group channel conversations)
export const channels = pgTable('channels', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id')
    .notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description').default(''),
  isPrivate: boolean('is_private').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// 4. Folders (user-scoped, custom order)
export const folders = pgTable(
  'folders',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    icon: text('icon').notNull().default('folder'),
    sortOrder: integer('sort_order').notNull().default(0),
    isCollapsed: boolean('is_collapsed').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index('folders_user_order_idx').on(t.userId, t.sortOrder)],
);

// 5. Conversations (1-on-1, group, channel)
export const conversations = pgTable(
  'conversations',
  {
    id: text('id').primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    channelId: text('channel_id').references(() => channels.id, {
      onDelete: 'set null',
    }),
    type: conversationTypeEnum('type').notNull().default('group'),
    name: text('name').notNull(),
    description: text('description').default(''),
    avatarUrl: text('avatar_url'),
    avatarColor: text('avatar_color').notNull().default('#059669'),
    themeColor: text('theme_color').notNull().default('emerald'),
    quickEmoji: text('quick_emoji').notNull().default('👍'),
    inviteCode: text('invite_code').notNull().unique(),
    folderKey: text('folder_key').notNull().default('Channels'), // default grouping label
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index('conversations_workspace_idx').on(t.workspaceId)],
);

// 6. Conversation Participants
export const conversationParticipants = pgTable(
  'conversation_participants',
  {
    id: serial('id').primaryKey(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    folderId: text('folder_id').references(() => folders.id, {
      onDelete: 'set null',
    }),
    role: participantRoleEnum('role').notNull().default('member'),
    readReceiptMode: chatReadReceiptModeEnum('read_receipt_mode')
      .notNull()
      .default('INHERIT'),
    muted: boolean('muted').notNull().default(false),
    pinned: boolean('pinned').notNull().default(false),
    archived: boolean('archived').notNull().default(false),
    lastReadAt: timestamp('last_read_at', { withTimezone: true }),
    joinedAt: timestamp('joined_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('conv_participants_unique_idx').on(t.conversationId, t.userId),
    index('conv_participants_user_idx').on(t.userId),
  ],
);

// 7. Messages (cursor-indexed by conversation_id, created_at, id)
export const messages = pgTable(
  'messages',
  {
    id: text('id').primaryKey(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    senderId: text('sender_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    clientMessageId: text('client_message_id'),
    content: text('content').notNull().default(''),
    type: messageTypeEnum('type').notNull().default('text'),
    replyToId: text('reply_to_id'),
    pollId: text('poll_id'),
    bookmarkedBy: text('bookmarked_by').array().notNull().default([]),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('messages_conv_cursor_idx').on(t.conversationId, t.createdAt, t.id),
    uniqueIndex('messages_sender_client_nonce_idx').on(
      t.senderId,
      t.clientMessageId,
    ),
  ],
);

// 8. Message Read Receipts
export const messageReadReceipts = pgTable(
  'message_read_receipts',
  {
    id: serial('id').primaryKey(),
    messageId: text('message_id')
      .notNull()
      .references(() => messages.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    readAt: timestamp('read_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('msg_read_receipts_unique_idx').on(t.messageId, t.userId),
    index('msg_read_receipts_msg_idx').on(t.messageId),
  ],
);

// 9. Message Reactions
export const messageReactions = pgTable(
  'message_reactions',
  {
    id: serial('id').primaryKey(),
    messageId: text('message_id')
      .notNull()
      .references(() => messages.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    emoji: text('emoji').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('msg_reactions_unique_idx').on(
      t.messageId,
      t.userId,
      t.emoji,
    ),
    index('msg_reactions_msg_idx').on(t.messageId),
  ],
);

// 10. Polls
export const polls = pgTable('polls', {
  id: text('id').primaryKey(),
  messageId: text('message_id')
    .notNull()
    .unique()
    .references(() => messages.id, { onDelete: 'cascade' }),
  question: text('question').notNull(),
  allowMultiple: boolean('allow_multiple').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// 11. Poll Options
export const pollOptions = pgTable(
  'poll_options',
  {
    id: text('id').primaryKey(),
    pollId: text('poll_id')
      .notNull()
      .references(() => polls.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('poll_options_poll_idx').on(t.pollId, t.sortOrder)],
);

// 12. Poll Votes (unique constraint prevents double voting)
export const pollVotes = pgTable(
  'poll_votes',
  {
    id: serial('id').primaryKey(),
    pollId: text('poll_id')
      .notNull()
      .references(() => polls.id, { onDelete: 'cascade' }),
    optionId: text('option_id')
      .notNull()
      .references(() => pollOptions.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('poll_votes_unique_idx').on(t.pollId, t.optionId, t.userId),
    index('poll_votes_poll_idx').on(t.pollId),
  ],
);

// 13. Attachments
export const attachments = pgTable(
  'attachments',
  {
    id: text('id').primaryKey(),
    messageId: text('message_id')
      .notNull()
      .references(() => messages.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    fileName: text('file_name').notNull().default('attachment'),
    mimeType: text('mime_type').notNull(),
    size: integer('size').notNull().default(0),
    thumbnailUrl: text('thumbnail_url'),
    durationMs: integer('duration_ms'),
    dateLabel: text('date_label'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index('attachments_msg_idx').on(t.messageId)],
);

// 14. User Presence
export const userPresence = pgTable('user_presence', {
  userId: text('user_id')
    .primaryKey()
    .references(() => profiles.id, { onDelete: 'cascade' }),
  status: presenceStatusEnum('status').notNull().default('offline'),
  lastSeen: timestamp('last_seen', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// 15. Call Logs (supports Calls rail view)
export const callLogs = pgTable('call_logs', {
  id: text('id').primaryKey(),
  conversationId: text('conversation_id')
    .notNull()
    .references(() => conversations.id, { onDelete: 'cascade' }),
  initiatorId: text('initiator_id')
    .notNull()
    .references(() => profiles.id, { onDelete: 'cascade' }),
  mode: text('mode').notNull().default('voice'), // voice | video
  status: text('status').notNull().default('completed'), // completed | missed | ongoing
  durationSec: integer('duration_sec').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
