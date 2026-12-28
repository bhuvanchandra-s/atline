import { db } from './index.ts';
import {
  attachments,
  callLogs,
  channels,
  conversationParticipants,
  conversations,
  folders,
  messageReactions,
  messageReadReceipts,
  messages,
  pollOptions,
  polls,
  pollVotes,
  profiles,
  userPresence,
  workspaces,
} from './schema.ts';
import { eq } from 'drizzle-orm';

export const SEED_WORKSPACE_ID = 'ws-nexus-hq';

export const SEED_USERS = [
  {
    id: 'user-elena',
    email: 'elena@nexuschat.io',
    displayName: 'Elena Rostova',
    roleTitle: 'Head of Product',
    avatarColor: '#059669',
    bio: 'Leading product strategy, launch comms, and team workflows.',
    defaultReadReceiptMode: 'ON' as const,
  },
  {
    id: 'user-marcus',
    email: 'marcus@nexuschat.io',
    displayName: 'Marcus Chen',
    roleTitle: 'Principal Engineer',
    avatarColor: '#2563EB',
    bio: 'Building real-time sync engines and low-latency APIs.',
    defaultReadReceiptMode: 'ON' as const,
  },
  {
    id: 'user-priya',
    email: 'priya@nexuschat.io',
    displayName: 'Priya Nair',
    roleTitle: 'Growth Marketing',
    avatarColor: '#D97706',
    bio: 'Campaign launches, customer pulse polls, and content.',
    defaultReadReceiptMode: 'ON' as const,
  },
  {
    id: 'user-daniel',
    email: 'daniel@nexuschat.io',
    displayName: 'Daniel Brooks',
    roleTitle: 'Support Lead',
    avatarColor: '#7C3AED',
    bio: 'Customer operations, SLAs, and release escalations.',
    defaultReadReceiptMode: 'OFF' as const, // Demonstrates global OFF default
  },
  {
    id: 'user-sofia',
    email: 'sofia@nexuschat.io',
    displayName: 'Sofia Alvarez',
    roleTitle: 'Enterprise Sales',
    avatarColor: '#E11D48',
    bio: 'Partner onboarding, pilots, and quarterly renewals.',
    defaultReadReceiptMode: 'ON' as const,
  },
];

export const SEED_FOLDER_DEFS = [
  { key: 'Channels', name: 'Channels', icon: 'hash', sortOrder: 0 },
  { key: 'Marketing', name: 'Marketing', icon: 'megaphone', sortOrder: 1 },
  { key: 'Development', name: 'Development', icon: 'code', sortOrder: 2 },
  { key: 'Support', name: 'Support', icon: 'headphones', sortOrder: 3 },
  { key: 'Sales', name: 'Sales', icon: 'briefcase', sortOrder: 4 },
];

// Generated local workspace photography assets
export const MEDIA_ASSETS = {
  workshop: '/src/assets/images/media_team_workshop_1798023090552.jpg',
  wireframe: '/src/assets/images/media_ui_wireframe_1798023090559.jpg',
  studio: '/src/assets/images/media_studio_glass_1798023090202.jpg',
  coffee: '/src/assets/images/media_coffee_notes_1798023090331.jpg',
  analytics: '/src/assets/images/media_analytics_screen_1798023090232.jpg',
  rooftop: '/src/assets/images/media_launch_celebration_1798023090205.jpg',
};

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = runSeed().catch((err) => {
    seedPromise = null;
    throw err;
  });
  return seedPromise;
}

async function runSeed(): Promise<void> {
  // Fast idempotency check
  const existing = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.id, SEED_WORKSPACE_ID))
    .limit(1);

  if (existing.length > 0) {
    return;
  }

  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60_000);
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000);
  const daysAgo = (d: number) => new Date(now - d * 86_400_000);

  // 1. Workspace
  await db
    .insert(workspaces)
    .values({
      id: SEED_WORKSPACE_ID,
      name: 'NexusChat HQ',
      slug: 'nexuschat-hq',
    })
    .onConflictDoNothing();

  // 2. Profiles & Presence
  for (const u of SEED_USERS) {
    await db
      .insert(profiles)
      .values({
        ...u,
        avatarUrl: null,
      })
      .onConflictDoNothing();

    await db
      .insert(userPresence)
      .values({
        userId: u.id,
        status:
          u.id === 'user-elena' || u.id === 'user-marcus' || u.id === 'user-priya'
            ? 'online'
            : u.id === 'user-daniel'
              ? 'away'
              : 'offline',
        lastSeen: u.id === 'user-sofia' ? minsAgo(18) : minsAgo(1),
      })
      .onConflictDoNothing();
  }

  // 3. Per-user Folders
  const folderIdFor = (userId: string, key: string) =>
    `fld-${userId}-${key.toLowerCase()}`;

  for (const u of SEED_USERS) {
    for (const def of SEED_FOLDER_DEFS) {
      await db
        .insert(folders)
        .values({
          id: folderIdFor(u.id, def.key),
          userId: u.id,
          name: def.name,
          icon: def.icon,
          sortOrder: def.sortOrder,
          isCollapsed: false,
        })
        .onConflictDoNothing();
    }
  }

  // 4. Channels
  const channelDefs = [
    {
      id: 'ch-brand-launch',
      name: 'q1-brand-launch',
      description: 'Campaign assets, stakeholder polls, and launch readiness.',
    },
    {
      id: 'ch-general',
      name: 'company-wide',
      description: 'Announcements, milestone recaps, and team updates.',
    },
    {
      id: 'ch-engineering',
      name: 'core-architecture',
      description: 'Real-time sync, database schema reviews, and deploys.',
    },
  ];
  for (const ch of channelDefs) {
    await db
      .insert(channels)
      .values({
        id: ch.id,
        workspaceId: SEED_WORKSPACE_ID,
        name: ch.name,
        description: ch.description,
        isPrivate: false,
      })
      .onConflictDoNothing();
  }

  // 5. Conversations
  const convDefs = [
    {
      id: 'conv-marketing-hub',
      channelId: 'ch-brand-launch',
      type: 'group' as const,
      name: 'Marketing & Growth Team',
      description:
        'Cross-functional launch room for Q1 campaigns, design feedback, and live team polls.',
      avatarColor: '#059669',
      themeColor: 'emerald',
      quickEmoji: '😍',
      inviteCode: 'NX-MKT-2026',
      folderKey: 'Marketing',
      updatedAt: minsAgo(3),
    },
    {
      id: 'conv-core-dev',
      channelId: 'ch-engineering',
      type: 'channel' as const,
      name: 'Engineering Core',
      description:
        'Socket.IO sync protocol, PostgreSQL indexing, and release checklists.',
      avatarColor: '#2563EB',
      themeColor: 'indigo',
      quickEmoji: '🚀',
      inviteCode: 'NX-DEV-2026',
      folderKey: 'Development',
      updatedAt: minsAgo(14),
    },
    {
      id: 'conv-announcements',
      channelId: 'ch-general',
      type: 'channel' as const,
      name: 'Announcements',
      description: 'Weekly town halls, office events, and shipping notes.',
      avatarColor: '#0F172A',
      themeColor: 'emerald',
      quickEmoji: '👏',
      inviteCode: 'NX-ALL-2026',
      folderKey: 'Channels',
      updatedAt: hoursAgo(2),
    },
    {
      id: 'conv-dm-marcus',
      channelId: null,
      type: 'direct' as const,
      name: 'Marcus Chen',
      description: 'Direct conversation with Marcus Chen.',
      avatarColor: '#2563EB',
      themeColor: 'ocean',
      quickEmoji: '👍',
      inviteCode: 'NX-DM-MARCUS',
      folderKey: 'Development',
      updatedAt: minsAgo(8),
    },
    {
      id: 'conv-dm-daniel',
      channelId: null,
      type: 'direct' as const,
      name: 'Daniel Brooks',
      description: 'Direct conversation with Daniel Brooks (Mutual Off demo).',
      avatarColor: '#7C3AED',
      themeColor: 'indigo',
      quickEmoji: '🤝',
      inviteCode: 'NX-DM-DANIEL',
      folderKey: 'Support',
      updatedAt: minsAgo(31),
    },
    {
      id: 'conv-support-desk',
      channelId: null,
      type: 'group' as const,
      name: 'Customer Escalations',
      description: 'Priority customer tickets, triage notes, and hotfix handoffs.',
      avatarColor: '#7C3AED',
      themeColor: 'amber',
      quickEmoji: '⚡',
      inviteCode: 'NX-SUP-2026',
      folderKey: 'Support',
      updatedAt: hoursAgo(1),
    },
    {
      id: 'conv-sales-enterprise',
      channelId: null,
      type: 'group' as const,
      name: 'Enterprise Deals',
      description: 'Pilot feedback, security reviews, and Q1 close plan.',
      avatarColor: '#E11D48',
      themeColor: 'rose',
      quickEmoji: '🔥',
      inviteCode: 'NX-SLS-2026',
      folderKey: 'Sales',
      updatedAt: hoursAgo(4),
    },
    {
      id: 'conv-archive-q4',
      channelId: null,
      type: 'group' as const,
      name: 'Q4 Retrospective Archive',
      description: 'Archived planning room from Q4 release cycle.',
      avatarColor: '#475569',
      themeColor: 'emerald',
      quickEmoji: '✅',
      inviteCode: 'NX-ARC-Q4',
      folderKey: 'Channels',
      updatedAt: daysAgo(5),
    },
  ];

  for (const c of convDefs) {
    await db
      .insert(conversations)
      .values({
        ...c,
        workspaceId: SEED_WORKSPACE_ID,
        avatarUrl: null,
      })
      .onConflictDoNothing();
  }

  // 6. Participants (including per-chat privacy modes & pinned/archived flags)
  const addPart = async (
    conversationId: string,
    userId: string,
    folderKey: string,
    opts: {
      role?: 'owner' | 'admin' | 'member';
      readReceiptMode?: 'INHERIT' | 'ON_FOR_ALL' | 'OFF_FOR_ALL' | 'MUTUAL_OFF';
      pinned?: boolean;
      archived?: boolean;
      muted?: boolean;
      lastReadAt?: Date;
    } = {},
  ) => {
    await db
      .insert(conversationParticipants)
      .values({
        conversationId,
        userId,
        folderId: folderIdFor(userId, folderKey),
        role: opts.role ?? 'member',
        readReceiptMode: opts.readReceiptMode ?? 'INHERIT',
        pinned: opts.pinned ?? false,
        archived: opts.archived ?? false,
        muted: opts.muted ?? false,
        lastReadAt: opts.lastReadAt ?? minsAgo(45),
      })
      .onConflictDoNothing();
  };

  // Marketing Hub — pinned for everyone; Daniel is INHERIT (OFF globally) to show anonymous group count!
  for (const u of SEED_USERS) {
    await addPart('conv-marketing-hub', u.id, 'Marketing', {
      role: u.id === 'user-elena' ? 'owner' : u.id === 'user-priya' ? 'admin' : 'member',
      pinned: true,
      lastReadAt: u.id === 'user-elena' ? minsAgo(1) : minsAgo(6),
    });
  }

  // Engineering Core
  for (const u of ['user-elena', 'user-marcus', 'user-daniel', 'user-priya']) {
    await addPart('conv-core-dev', u, 'Development', {
      role: u === 'user-marcus' ? 'owner' : 'member',
      pinned: u === 'user-marcus',
      lastReadAt: minsAgo(25),
    });
  }

  // Announcements
  for (const u of SEED_USERS) {
    await addPart('conv-announcements', u.id, 'Channels', {
      role: u.id === 'user-elena' ? 'owner' : 'member',
      lastReadAt: hoursAgo(3),
    });
  }

  // Direct: Elena <-> Marcus (both ON by default, great for toggling live!)
  await addPart('conv-dm-marcus', 'user-elena', 'Development', {
    pinned: true,
    readReceiptMode: 'INHERIT',
    lastReadAt: minsAgo(10),
  });
  await addPart('conv-dm-marcus', 'user-marcus', 'Development', {
    pinned: true,
    readReceiptMode: 'INHERIT',
    lastReadAt: minsAgo(9),
  });

  // Direct: Elena <-> Daniel (MUTUAL_OFF for Elena here to show eye-off icon immediately!)
  await addPart('conv-dm-daniel', 'user-elena', 'Support', {
    readReceiptMode: 'MUTUAL_OFF',
    lastReadAt: minsAgo(35),
  });
  await addPart('conv-dm-daniel', 'user-daniel', 'Support', {
    readReceiptMode: 'INHERIT', // Daniel's global default is OFF
    lastReadAt: minsAgo(35),
  });

  // Support Escalations
  for (const u of ['user-elena', 'user-daniel', 'user-marcus', 'user-sofia']) {
    await addPart('conv-support-desk', u, 'Support', {
      role: u === 'user-daniel' ? 'owner' : 'member',
      readReceiptMode: u === 'user-elena' ? 'OFF_FOR_ALL' : 'INHERIT',
      lastReadAt: hoursAgo(2),
    });
  }

  // Sales Enterprise
  for (const u of ['user-elena', 'user-sofia', 'user-priya']) {
    await addPart('conv-sales-enterprise', u, 'Sales', {
      role: u === 'user-sofia' ? 'owner' : 'member',
      lastReadAt: hoursAgo(5),
    });
  }

  // Archive
  for (const u of ['user-elena', 'user-marcus', 'user-priya']) {
    await addPart('conv-archive-q4', u, 'Channels', {
      archived: true,
      lastReadAt: daysAgo(5),
    });
  }

  // 7. Messages in Marketing & Growth Team (showcases poll, photos, links, replies, reactions, voice note)
  const mktMessages = [
    {
      id: 'msg-mkt-1',
      senderId: 'user-priya',
      type: 'text' as const,
      content:
        'Morning team! Sharing the updated studio workshop shots and Q1 creative brief before our afternoon review. https://nexuschat.io/briefs/q1-launch',
      createdAt: hoursAgo(5),
    },
    {
      id: 'msg-mkt-2',
      senderId: 'user-marcus',
      type: 'image' as const,
      content: 'Studio walkthrough & sunlit collaboration space from yesterday.',
      createdAt: hoursAgo(4.5),
    },
    {
      id: 'msg-mkt-3',
      senderId: 'user-elena',
      type: 'text' as const,
      content:
        'These look super crisp. Love the natural lighting and emerald plant tones — matches our brand refresh direction perfectly.',
      replyToId: 'msg-mkt-2',
      createdAt: hoursAgo(4.2),
    },
    {
      id: 'msg-mkt-4',
      senderId: 'user-priya',
      type: 'text' as const,
      content:
        'Quick pulse check before we lock the final hero layout for the customer portal — how is everyone feeling about the new onboarding flow?',
      createdAt: minsAgo(48),
    },
    {
      id: 'msg-mkt-poll',
      senderId: 'user-priya',
      type: 'poll' as const,
      content: 'How satisfied are you with the new Q1 onboarding flow?',
      pollId: 'poll-q1-onboarding',
      createdAt: minsAgo(45),
    },
    {
      id: 'msg-mkt-5',
      senderId: 'user-sofia',
      type: 'voice' as const,
      content: 'Voice note · Quick feedback from the Northwind pilot team',
      createdAt: minsAgo(22),
    },
    {
      id: 'msg-mkt-6',
      senderId: 'user-daniel',
      type: 'file' as const,
      content: 'Q1_Onboarding_Audit_v2.pdf',
      createdAt: minsAgo(15),
    },
    {
      id: 'msg-mkt-7',
      senderId: 'user-elena',
      type: 'text' as const,
      content:
        'Thanks everyone! Let’s finalize the copy and check the analytics dashboard mock here: https://nexuschat.io/analytics/q1-funnel',
      bookmarkedBy: ['user-elena'],
      createdAt: minsAgo(3),
    },
  ];

  for (const m of mktMessages) {
    await db
      .insert(messages)
      .values({
        id: m.id,
        conversationId: 'conv-marketing-hub',
        senderId: m.senderId,
        type: m.type,
        content: m.content,
        replyToId: m.replyToId ?? null,
        pollId: m.pollId ?? null,
        bookmarkedBy: m.bookmarkedBy ?? [],
        createdAt: m.createdAt,
      })
      .onConflictDoNothing();
  }

  // Interactive Poll in Marketing Hub (Not Satisfied 60% | Satisfied 40% matching spec!)
  await db
    .insert(polls)
    .values({
      id: 'poll-q1-onboarding',
      messageId: 'msg-mkt-poll',
      question: 'Are you satisfied with the new Q1 onboarding flow?',
      allowMultiple: false,
      createdAt: minsAgo(45),
    })
    .onConflictDoNothing();

  await db
    .insert(pollOptions)
    .values([
      {
        id: 'opt-satisfied',
        pollId: 'poll-q1-onboarding',
        text: 'Satisfied',
        sortOrder: 0,
      },
      {
        id: 'opt-not-satisfied',
        pollId: 'poll-q1-onboarding',
        text: 'Not Satisfied',
        sortOrder: 1,
      },
    ])
    .onConflictDoNothing();

  // 5 voters -> 3 Not Satisfied (60%), 2 Satisfied (40%)
  await db
    .insert(pollVotes)
    .values([
      { pollId: 'poll-q1-onboarding', optionId: 'opt-not-satisfied', userId: 'user-marcus' },
      { pollId: 'poll-q1-onboarding', optionId: 'opt-not-satisfied', userId: 'user-daniel' },
      { pollId: 'poll-q1-onboarding', optionId: 'opt-not-satisfied', userId: 'user-sofia' },
      { pollId: 'poll-q1-onboarding', optionId: 'opt-satisfied', userId: 'user-priya' },
      { pollId: 'poll-q1-onboarding', optionId: 'opt-satisfied', userId: 'user-elena' },
    ])
    .onConflictDoNothing();

  // Shared Photos & Attachments (12 items for 3x4 grid with blurred date overlay!)
  const mktAttachments = [
    {
      id: 'att-mkt-1',
      messageId: 'msg-mkt-2',
      url: MEDIA_ASSETS.workshop,
      fileName: 'team-workshop.jpg',
      mimeType: 'image/jpeg',
      size: 482000,
      dateLabel: '28 Dec',
      createdAt: daysAgo(1),
    },
    {
      id: 'att-mkt-2',
      messageId: 'msg-mkt-2',
      url: MEDIA_ASSETS.wireframe,
      fileName: 'wireframe-flatlay.jpg',
      mimeType: 'image/jpeg',
      size: 394000,
      dateLabel: '28 Dec',
      createdAt: daysAgo(1),
    },
    {
      id: 'att-mkt-3',
      messageId: 'msg-mkt-2',
      url: MEDIA_ASSETS.studio,
      fileName: 'studio-atrium.jpg',
      mimeType: 'image/jpeg',
      size: 512000,
      dateLabel: '26 Dec',
      createdAt: daysAgo(3),
    },
    {
      id: 'att-mkt-4',
      messageId: 'msg-mkt-2',
      url: MEDIA_ASSETS.coffee,
      fileName: 'coffee-notes.jpg',
      mimeType: 'image/jpeg',
      size: 318000,
      dateLabel: '24 Dec',
      createdAt: daysAgo(4),
    },
    {
      id: 'att-mkt-5',
      messageId: 'msg-mkt-2',
      url: MEDIA_ASSETS.analytics,
      fileName: 'analytics-screen.jpg',
      mimeType: 'image/jpeg',
      size: 421000,
      dateLabel: '22 Dec',
      createdAt: daysAgo(5),
    },
    {
      id: 'att-mkt-6',
      messageId: 'msg-mkt-2',
      url: MEDIA_ASSETS.rooftop,
      fileName: 'launch-terrace.jpg',
      mimeType: 'image/jpeg',
      size: 560000,
      dateLabel: '20 Dec',
      createdAt: daysAgo(7),
    },
    // Voice note attachment
    {
      id: 'att-mkt-voice',
      messageId: 'msg-mkt-5',
      url: 'voice://northwind-feedback',
      fileName: 'northwind-feedback.webm',
      mimeType: 'audio/webm',
      size: 84200,
      durationMs: 28000,
      dateLabel: '28 Dec',
      createdAt: minsAgo(22),
    },
    // File attachment
    {
      id: 'att-mkt-pdf',
      messageId: 'msg-mkt-6',
      url: 'https://nexuschat.io/files/Q1_Onboarding_Audit_v2.pdf',
      fileName: 'Q1_Onboarding_Audit_v2.pdf',
      mimeType: 'application/pdf',
      size: 2480000,
      dateLabel: '28 Dec',
      createdAt: minsAgo(15),
    },
  ];

  for (const a of mktAttachments) {
    await db
      .insert(attachments)
      .values({
        ...a,
        thumbnailUrl: a.mimeType.startsWith('image/') ? a.url : null,
        durationMs: a.durationMs ?? null,
      })
      .onConflictDoNothing();
  }

  // Reactions in Marketing Hub
  await db
    .insert(messageReactions)
    .values([
      { messageId: 'msg-mkt-2', userId: 'user-elena', emoji: '😍' },
      { messageId: 'msg-mkt-2', userId: 'user-priya', emoji: '😍' },
      { messageId: 'msg-mkt-2', userId: 'user-sofia', emoji: '😍' },
      { messageId: 'msg-mkt-2', userId: 'user-marcus', emoji: '🔥' },
      { messageId: 'msg-mkt-3', userId: 'user-priya', emoji: '👏' },
      { messageId: 'msg-mkt-7', userId: 'user-marcus', emoji: '👍' },
      { messageId: 'msg-mkt-7', userId: 'user-priya', emoji: '🚀' },
    ])
    .onConflictDoNothing();

  // Read Receipts (note: Daniel has global OFF, demonstrating privacy filtering)
  await db
    .insert(messageReadReceipts)
    .values([
      { messageId: 'msg-mkt-7', userId: 'user-marcus', readAt: minsAgo(2) },
      { messageId: 'msg-mkt-7', userId: 'user-priya', readAt: minsAgo(1) },
      { messageId: 'msg-mkt-3', userId: 'user-marcus', readAt: hoursAgo(4) },
      { messageId: 'msg-mkt-3', userId: 'user-priya', readAt: hoursAgo(4) },
      { messageId: 'msg-mkt-3', userId: 'user-sofia', readAt: hoursAgo(3.5) },
    ])
    .onConflictDoNothing();

  // Messages for other conversations
  const otherMessages = [
    // Engineering Core
    {
      id: 'msg-dev-1',
      conversationId: 'conv-core-dev',
      senderId: 'user-marcus',
      type: 'text' as const,
      content:
        'Switched chat history pagination to keyset `(created_at, id)` cursors — query latency dropped cleanly even under active message bursts.',
      createdAt: hoursAgo(1.5),
    },
    {
      id: 'msg-dev-2',
      conversationId: 'conv-core-dev',
      senderId: 'user-elena',
      type: 'text' as const,
      content: 'Nice! Are duplicate client retries blocked by the unique nonce index?',
      createdAt: minsAgo(40),
    },
    {
      id: 'msg-dev-3',
      conversationId: 'conv-core-dev',
      senderId: 'user-marcus',
      type: 'text' as const,
      content:
        'Yep, `(sender_id, client_message_id)` enforces idempotency and Socket.IO reconciles optimistic bubbles cleanly. Docs: https://nexuschat.io/docs/realtime',
      bookmarkedBy: ['user-elena'],
      createdAt: minsAgo(14),
    },
    // Announcements
    {
      id: 'msg-ann-1',
      conversationId: 'conv-announcements',
      senderId: 'user-elena',
      type: 'text' as const,
      content:
        'Welcome to NexusChat! Try toggling **Local Read Receipts** per conversation in the right panel without changing your global preference.',
      createdAt: hoursAgo(2),
    },
    // DM Marcus
    {
      id: 'msg-dm-m-1',
      conversationId: 'conv-dm-marcus',
      senderId: 'user-elena',
      type: 'text' as const,
      content: 'Hey Marcus, can you verify the read-receipt edge case when a user flips from ON to MUTUAL_OFF mid-conversation?',
      createdAt: minsAgo(12),
    },
    {
      id: 'msg-dm-m-2',
      conversationId: 'conv-dm-marcus',
      senderId: 'user-marcus',
      type: 'text' as const,
      content:
        'On it — checking both sender-side masking and typing-indicator suppression now. Try toggling the right panel!',
      createdAt: minsAgo(8),
    },
    // DM Daniel (MUTUAL_OFF)
    {
      id: 'msg-dm-d-1',
      conversationId: 'conv-dm-daniel',
      senderId: 'user-daniel',
      type: 'text' as const,
      content: 'FYI my global default is OFF, and you set this chat to Mutual Off. Neither of us emits read ticks or typing indicators here.',
      createdAt: minsAgo(31),
    },
    // Support
    {
      id: 'msg-sup-1',
      conversationId: 'conv-support-desk',
      senderId: 'user-daniel',
      type: 'text' as const,
      content: 'Ticket #418 resolved — customer verified instant poll updates across EU/APAC.',
      createdAt: hoursAgo(1),
    },
    // Sales
    {
      id: 'msg-sls-1',
      conversationId: 'conv-sales-enterprise',
      senderId: 'user-sofia',
      type: 'text' as const,
      content: 'Northwind loved the per-chat privacy controls for executive deal rooms.',
      createdAt: hoursAgo(4),
    },
    // Archive
    {
      id: 'msg-arc-1',
      conversationId: 'conv-archive-q4',
      senderId: 'user-priya',
      type: 'text' as const,
      content: 'Wrapping up Q4 retrospective notes — moving future discussions into Marketing & Growth Team.',
      createdAt: daysAgo(5),
    },
  ];

  for (const m of otherMessages) {
    await db
      .insert(messages)
      .values({
        ...m,
        bookmarkedBy: m.bookmarkedBy ?? [],
      })
      .onConflictDoNothing();
  }

  // Read receipt on DM Marcus to show live emerald double-tick immediately
  await db
    .insert(messageReadReceipts)
    .values([
      { messageId: 'msg-dm-m-1', userId: 'user-marcus', readAt: minsAgo(10) },
      { messageId: 'msg-dev-2', userId: 'user-marcus', readAt: minsAgo(35) },
    ])
    .onConflictDoNothing();

  // Seed call logs
  await db
    .insert(callLogs)
    .values([
      {
        id: 'call-1',
        conversationId: 'conv-marketing-hub',
        initiatorId: 'user-elena',
        mode: 'video',
        status: 'completed',
        durationSec: 1840,
        createdAt: hoursAgo(3),
      },
      {
        id: 'call-2',
        conversationId: 'conv-dm-marcus',
        initiatorId: 'user-marcus',
        mode: 'voice',
        status: 'completed',
        durationSec: 425,
        createdAt: daysAgo(1),
      },
      {
        id: 'call-3',
        conversationId: 'conv-support-desk',
        initiatorId: 'user-daniel',
        mode: 'voice',
        status: 'missed',
        durationSec: 0,
        createdAt: daysAgo(2),
      },
    ])
    .onConflictDoNothing();
}
