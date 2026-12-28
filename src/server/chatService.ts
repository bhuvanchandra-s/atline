import crypto from 'node:crypto';
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  lt,
  or,
  sql,
} from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  attachments,
  callLogs,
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
} from '../db/schema.ts';
import { SEED_FOLDER_DEFS, SEED_WORKSPACE_ID } from '../db/seed.ts';
import {
  canShareActivitySignal,
  isSafeHttpUrl,
  resolveEffectiveReadReceiptMode,
  type AttachmentDTO,
  type BookmarkItemDTO,
  type CallLogDTO,
  type ChatReadReceiptMode,
  type ConversationParticipantDTO,
  type ConversationSummaryDTO,
  type DefaultReadReceiptMode,
  type EffectiveReadReceiptMode,
  type FolderDTO,
  type MessageDTO,
  type MessageType,
  type PollDTO,
  type ProfileDTO,
  type ReactionSummaryDTO,
  type ReadReceiptSummaryDTO,
  type ThemeColorKey,
  type TickState,
} from '../shared/types.ts';

function sanitizePlainText(input: string, maxLen = 4000): string {
  // Strip null bytes and trim; React safe bindings handle HTML escaping.
  return input.replace(/\0/g, '').trim().slice(0, maxLen);
}

function wrapDbError(label: string, err: unknown): Error {
  console.error(`[NexusChat DB] ${label}:`, err);
  return new Error('Database operation failed. Please try again.', {
    cause: err,
  });
}

export async function listProfiles(): Promise<ProfileDTO[]> {
  try {
    const rows = await db
      .select({
        id: profiles.id,
        email: profiles.email,
        handle: profiles.handle,
        displayName: profiles.displayName,
        roleTitle: profiles.roleTitle,
        phoneNumber: profiles.phoneNumber,
        gender: profiles.gender,
        accountType: profiles.accountType,
        website: profiles.website,
        isSeededDemo: profiles.isSeededDemo,
        avatarUrl: profiles.avatarUrl,
        avatarColor: profiles.avatarColor,
        bio: profiles.bio,
        defaultReadReceiptMode: profiles.defaultReadReceiptMode,
        status: userPresence.status,
        lastSeen: userPresence.lastSeen,
      })
      .from(profiles)
      .leftJoin(userPresence, eq(userPresence.userId, profiles.id))
      .orderBy(asc(profiles.displayName));

    return rows.map((r) => ({
      id: r.id,
      email: r.email,
      handle:
        r.handle ||
        r.displayName
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9._]+/g, '.')
          .replace(/^[._]+|[._]+$/g, '') ||
        'member',
      displayName: r.displayName,
      roleTitle: r.roleTitle,
      phoneNumber: r.phoneNumber ?? null,
      gender: r.gender ?? '',
      accountType: r.accountType === 'business' ? 'business' : 'personal',
      website: r.website ?? '',
      isSeededDemo: r.isSeededDemo,
      avatarUrl: r.avatarUrl,
      avatarColor: r.avatarColor,
      bio: r.bio ?? '',
      defaultReadReceiptMode: r.defaultReadReceiptMode,
      status: r.status ?? 'offline',
      lastSeen: r.lastSeen ? r.lastSeen.toISOString() : null,
    }));
  } catch (err) {
    throw wrapDbError('listProfiles', err);
  }
}

export async function getOrCreateFirebaseProfile(
  firebaseUid: string,
  email: string,
  displayName: string,
): Promise<ProfileDTO> {
  try {
    const existingByUid = await db
      .select()
      .from(profiles)
      .where(eq(profiles.firebaseUid, firebaseUid))
      .limit(1);

    let profile = existingByUid[0];
    if (!profile && email) {
      const byEmail = await db
        .select()
        .from(profiles)
        .where(eq(profiles.email, email))
        .limit(1);
      if (byEmail[0]) {
        const updated = await db
          .update(profiles)
          .set({ firebaseUid })
          .where(eq(profiles.id, byEmail[0].id))
          .returning();
        profile = updated[0];
      }
    }

    if (!profile) {
      const newId = `user-${crypto.randomUUID().slice(0, 8)}`;
      const cleanName = sanitizePlainText(displayName || 'Atline Member', 80);
      const baseHandle = (cleanName || email.split('@')[0] || 'member')
        .toLowerCase()
        .replace(/[^a-z0-9._]+/g, '.')
        .replace(/\.{2,}/g, '.')
        .replace(/^[._]+|[._]+$/g, '')
        .slice(0, 24) || 'member';
      const existingHandle = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(eq(profiles.handle, baseHandle))
        .limit(1);
      const finalHandle =
        existingHandle.length > 0 ? `${baseHandle}.${crypto.randomUUID().slice(0, 4)}` : baseHandle;

      const inserted = await db
        .insert(profiles)
        .values({
          id: newId,
          firebaseUid,
          email: email || `${newId}@atline.local`,
          handle: finalHandle,
          displayName: cleanName,
          roleTitle: `@${finalHandle}`,
          accountType: 'personal',
          isSeededDemo: false,
          avatarColor: '#111111',
          defaultReadReceiptMode: 'ON',
        })
        .onConflictDoNothing()
        .returning();
      profile = inserted[0];

      if (profile) {
        await db
          .insert(userPresence)
          .values({ userId: profile.id, status: 'online', lastSeen: new Date() })
          .onConflictDoNothing();

        for (const def of SEED_FOLDER_DEFS) {
          await db
            .insert(folders)
            .values({
              id: `fld-${profile.id}-${def.key.toLowerCase()}`,
              userId: profile.id,
              name: def.name,
              icon: def.icon,
              sortOrder: def.sortOrder,
            })
            .onConflictDoNothing();
        }
      } else {
        const refetched = await db
          .select()
          .from(profiles)
          .where(eq(profiles.firebaseUid, firebaseUid))
          .limit(1);
        profile = refetched[0];
      }
    }

    const pres = await db
      .select()
      .from(userPresence)
      .where(eq(userPresence.userId, profile.id))
      .limit(1);

    const fallbackHandle =
      profile.displayName
        .toLowerCase()
        .replace(/[^a-z0-9._]+/g, '.')
        .replace(/^[._]+|[._]+$/g, '')
        .slice(0, 32) || 'member';

    return {
      id: profile.id,
      email: profile.email,
      handle: profile.handle || fallbackHandle,
      displayName: profile.displayName,
      roleTitle: profile.roleTitle,
      phoneNumber: profile.phoneNumber ?? null,
      gender: profile.gender ?? '',
      accountType: profile.accountType === 'business' ? 'business' : 'personal',
      website: profile.website ?? '',
      isSeededDemo: profile.isSeededDemo,
      avatarUrl: profile.avatarUrl,
      avatarColor: profile.avatarColor,
      bio: profile.bio ?? '',
      defaultReadReceiptMode: profile.defaultReadReceiptMode,
      status: pres[0]?.status ?? 'online',
      lastSeen: pres[0]?.lastSeen ? pres[0].lastSeen.toISOString() : null,
    };
  } catch (err) {
    throw wrapDbError('getOrCreateFirebaseProfile', err);
  }
}

export async function getUserFolders(userId: string): Promise<FolderDTO[]> {
  try {
    const rows = await db
      .select()
      .from(folders)
      .where(eq(folders.userId, userId))
      .orderBy(asc(folders.sortOrder));
    return rows.map((f) => ({
      id: f.id,
      userId: f.userId,
      name: f.name,
      icon: f.icon,
      sortOrder: f.sortOrder,
      isCollapsed: f.isCollapsed,
    }));
  } catch (err) {
    throw wrapDbError('getUserFolders', err);
  }
}

export async function toggleFolderCollapsed(
  userId: string,
  folderId: string,
  isCollapsed: boolean,
): Promise<void> {
  try {
    await db
      .update(folders)
      .set({ isCollapsed })
      .where(and(eq(folders.id, folderId), eq(folders.userId, userId)));
  } catch (err) {
    throw wrapDbError('toggleFolderCollapsed', err);
  }
}

export async function setPresenceStatus(
  userId: string,
  status: 'online' | 'away' | 'offline',
): Promise<{ userId: string; status: 'online' | 'away' | 'offline'; lastSeen: string }> {
  try {
    const now = new Date();
    await db
      .insert(userPresence)
      .values({ userId, status, lastSeen: now })
      .onConflictDoUpdate({
        target: userPresence.userId,
        set: { status, lastSeen: now },
      });
    return { userId, status, lastSeen: now.toISOString() };
  } catch (err) {
    throw wrapDbError('setPresenceStatus', err);
  }
}

export async function isParticipant(
  conversationId: string,
  userId: string,
): Promise<boolean> {
  const row = await db
    .select({ id: conversationParticipants.id })
    .from(conversationParticipants)
    .where(
      and(
        eq(conversationParticipants.conversationId, conversationId),
        eq(conversationParticipants.userId, userId),
      ),
    )
    .limit(1);
  return row.length > 0;
}

export async function getConversationParticipantIds(
  conversationId: string,
): Promise<string[]> {
  const rows = await db
    .select({ userId: conversationParticipants.userId })
    .from(conversationParticipants)
    .where(eq(conversationParticipants.conversationId, conversationId));
  return rows.map((r) => r.userId);
}

/**
 * Resolves effective read receipt mode for every participant in a conversation.
 */
export async function getEffectiveModeMap(
  conversationId: string,
): Promise<
  Map<
    string,
    {
      chatMode: ChatReadReceiptMode;
      globalMode: DefaultReadReceiptMode;
      effective: EffectiveReadReceiptMode;
      handle: string;
      displayName: string;
      avatarColor: string;
      roleTitle: string;
      avatarUrl: string | null;
      role: 'owner' | 'admin' | 'member';
      status: 'online' | 'away' | 'offline';
      lastSeen: Date | null;
      lastReadAt: Date | null;
    }
  >
> {
  const rows = await db
    .select({
      userId: conversationParticipants.userId,
      chatMode: conversationParticipants.readReceiptMode,
      role: conversationParticipants.role,
      lastReadAt: conversationParticipants.lastReadAt,
      globalMode: profiles.defaultReadReceiptMode,
      handle: profiles.handle,
      displayName: profiles.displayName,
      avatarColor: profiles.avatarColor,
      roleTitle: profiles.roleTitle,
      avatarUrl: profiles.avatarUrl,
      status: userPresence.status,
      lastSeen: userPresence.lastSeen,
    })
    .from(conversationParticipants)
    .innerJoin(profiles, eq(profiles.id, conversationParticipants.userId))
    .leftJoin(userPresence, eq(userPresence.userId, profiles.id))
    .where(eq(conversationParticipants.conversationId, conversationId));

  const map = new Map();
  for (const r of rows) {
    map.set(r.userId, {
      chatMode: r.chatMode,
      globalMode: r.globalMode,
      effective: resolveEffectiveReadReceiptMode(r.chatMode, r.globalMode),
      handle:
        r.handle ||
        r.displayName
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9._]+/g, '.')
          .replace(/^[._]+|[._]+$/g, '') ||
        'member',
      displayName: r.displayName,
      avatarColor: r.avatarColor,
      roleTitle: r.roleTitle,
      avatarUrl: r.avatarUrl,
      role: r.role,
      status: r.status ?? 'offline',
      lastSeen: r.lastSeen ?? null,
      lastReadAt: r.lastReadAt ?? null,
    });
  }
  return map;
}

function buildReadReceiptSummary(
  msgSenderId: string,
  viewerId: string,
  rawReceipts: Array<{ userId: string; readAt: Date }>,
  modeMap: Awaited<ReturnType<typeof getEffectiveModeMap>>,
  onlineUserIds: Set<string>,
): ReadReceiptSummaryDTO {
  const viewerEntry = modeMap.get(viewerId);
  const viewerEffective = viewerEntry?.effective ?? 'OFF_FOR_ALL';

  // Suppress receipts for messages not sent by viewer (we only show ticks on own messages)
  const senderEntry = modeMap.get(msgSenderId);
  const senderEffective = senderEntry?.effective ?? 'OFF_FOR_ALL';

  // Determine whether ANY counterparty in the chat is online (for delivered tick)
  const otherMembers = [...modeMap.keys()].filter((id) => id !== msgSenderId);
  const someoneDelivered =
    otherMembers.length > 0 &&
    otherMembers.some((id) => onlineUserIds.has(id) || modeMap.get(id)?.status !== 'offline');

  if (msgSenderId !== viewerId) {
    return {
      tickState: 'sent',
      visibleReaders: [],
      anonymousReadCount: 0,
      suppressedByPrivacy: viewerEffective !== 'ON_FOR_ALL',
    };
  }

  // If viewer (sender) has opted out of receipts in this chat -> mask EVERYTHING
  if (senderEffective !== 'ON_FOR_ALL') {
    return {
      tickState: 'hidden',
      visibleReaders: [],
      anonymousReadCount: 0,
      suppressedByPrivacy: true,
    };
  }

  // Filter receipts excluding self
  const otherReceipts = rawReceipts.filter((r) => r.userId !== msgSenderId);
  const visibleReaders: ReadReceiptSummaryDTO['visibleReaders'] = [];
  let anonymousReadCount = 0;

  for (const r of otherReceipts) {
    const readerEntry = modeMap.get(r.userId);
    if (!readerEntry) continue;
    if (readerEntry.effective === 'ON_FOR_ALL') {
      visibleReaders.push({
        id: r.userId,
        displayName: readerEntry.displayName,
        avatarColor: readerEntry.avatarColor,
        readAt: r.readAt.toISOString(),
      });
    } else {
      // Group privacy edge case: reader opted out; never leak their name
      // (For newly read messages server won't insert receipts for opted-out users,
      // but if a user switches from ON -> OFF later, existing rows stay suppressed!)
      anonymousReadCount += 1;
    }
  }

  // For 1-on-1 chats: if counterparty is OFF/MUTUAL_OFF, show eye-off/hidden
  const isDirect = otherMembers.length === 1;
  if (isDirect) {
    const peer = modeMap.get(otherMembers[0]);
    if (peer && peer.effective !== 'ON_FOR_ALL') {
      return {
        tickState: 'hidden',
        visibleReaders: [],
        anonymousReadCount: 0,
        suppressedByPrivacy: true,
      };
    }
  }

  let tickState: TickState = 'sent';
  if (visibleReaders.length > 0) {
    tickState = 'read';
  } else if (someoneDelivered) {
    tickState = 'delivered';
  }

  return {
    tickState,
    visibleReaders,
    anonymousReadCount,
    suppressedByPrivacy: false,
  };
}

export async function listConversationsForUser(
  userId: string,
  onlineUserIds: Set<string>,
  searchQuery?: string,
): Promise<ConversationSummaryDTO[]> {
  try {
    const myMemberships = await db
      .select()
      .from(conversationParticipants)
      .where(eq(conversationParticipants.userId, userId));

    if (myMemberships.length === 0) return [];

    const convIds = myMemberships.map((m) => m.conversationId);
    const convRows = await db
      .select()
      .from(conversations)
      .where(inArray(conversations.id, convIds))
      .orderBy(desc(conversations.updatedAt));

    const results: ConversationSummaryDTO[] = [];

    for (const c of convRows) {
      const myMem = myMemberships.find((m) => m.conversationId === c.id)!;
      const modeMap = await getEffectiveModeMap(c.id);
      const myInfo = modeMap.get(userId);
      const myEffective = myInfo?.effective ?? 'ON_FOR_ALL';

      // Determine display name for 1-on-1 chats (show the other participant)
      const otherEntries = [...modeMap.entries()].filter(([uid]) => uid !== userId);
      let displayName = c.name;
      let displayAvatarColor = c.avatarColor;
      let displayAvatarUrl = c.avatarUrl;
      let counterpartyEffectiveMode: EffectiveReadReceiptMode | null = null;
      if (c.type === 'direct' && otherEntries.length === 1) {
        const [, peer] = otherEntries[0];
        displayName = peer.displayName;
        displayAvatarColor = peer.avatarColor;
        displayAvatarUrl = peer.avatarUrl;
        counterpartyEffectiveMode = peer.effective;
      }

      if (
        searchQuery &&
        searchQuery.trim().length > 0 &&
        !displayName.toLowerCase().includes(searchQuery.trim().toLowerCase()) &&
        !(c.folderKey ?? '').toLowerCase().includes(searchQuery.trim().toLowerCase())
      ) {
        continue;
      }

      // Compute unread count
      const unreadRows = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(messages)
        .where(
          and(
            eq(messages.conversationId, c.id),
            sql`${messages.senderId} != ${userId}`,
            sql`${messages.deletedAt} IS NULL`,
            myMem.lastReadAt
              ? sql`${messages.createdAt} > ${myMem.lastReadAt}`
              : sql`true`,
          ),
        );
      const unreadCount = unreadRows[0]?.count ?? 0;

      // Latest message
      const latestMsgRows = await db
        .select({
          id: messages.id,
          senderId: messages.senderId,
          type: messages.type,
          content: messages.content,
          createdAt: messages.createdAt,
          deletedAt: messages.deletedAt,
        })
        .from(messages)
        .where(eq(messages.conversationId, c.id))
        .orderBy(desc(messages.createdAt), desc(messages.id))
        .limit(1);

      let lastMessage: ConversationSummaryDTO['lastMessage'] = null;
      if (latestMsgRows[0]) {
        const lm = latestMsgRows[0];
        const lmReceipts = await db
          .select({
            userId: messageReadReceipts.userId,
            readAt: messageReadReceipts.readAt,
          })
          .from(messageReadReceipts)
          .where(eq(messageReadReceipts.messageId, lm.id));
        const receiptSummary = buildReadReceiptSummary(
          lm.senderId,
          userId,
          lmReceipts,
          modeMap,
          onlineUserIds,
        );
        lastMessage = {
          id: lm.id,
          senderId: lm.senderId,
          senderName: modeMap.get(lm.senderId)?.displayName ?? 'Member',
          type: lm.type,
          content: lm.deletedAt ? 'Message deleted' : lm.content,
          createdAt: lm.createdAt.toISOString(),
          tickState: receiptSummary.tickState,
          deletedAt: lm.deletedAt ? lm.deletedAt.toISOString() : null,
        };
      }

      // Build participants DTO masking lastSeen & read mode per privacy rules
      const participantsDTO: ConversationParticipantDTO[] = [...modeMap.entries()].map(
        ([uid, info]) => {
          const isSelf = uid === userId;
          const allowSignals =
            isSelf || canShareActivitySignal(myEffective, info.effective);
          const effectiveStatus = onlineUserIds.has(uid)
            ? 'online'
            : info.status === 'online'
              ? 'online'
              : info.status;
          return {
            userId: uid,
            handle: info.handle,
            displayName: info.displayName,
            roleTitle: info.roleTitle,
            avatarColor: info.avatarColor,
            avatarUrl: info.avatarUrl,
            role: info.role,
            status: allowSignals ? effectiveStatus : 'offline',
            lastSeen:
              allowSignals && info.lastSeen ? info.lastSeen.toISOString() : null,
            // Only disclose full mode enum for self; for peers expose masked boolean
            effectiveReadReceiptMode: isSelf ? info.effective : info.effective === 'ON_FOR_ALL' ? 'ON_FOR_ALL' : 'OFF_FOR_ALL',
            readReceiptMode: isSelf ? info.chatMode : undefined,
            canRevealReadStatusToMe: isSelf ? true : allowSignals,
            lastReadAt:
              allowSignals && info.lastReadAt ? info.lastReadAt.toISOString() : null,
          };
        },
      );

      const onlineCount = participantsDTO.filter(
        (p) => p.status === 'online' && p.userId !== userId,
      ).length;

      const receiptsSuppressedInList =
        myEffective !== 'ON_FOR_ALL' ||
        (c.type === 'direct' &&
          counterpartyEffectiveMode !== null &&
          counterpartyEffectiveMode !== 'ON_FOR_ALL');

      results.push({
        id: c.id,
        workspaceId: c.workspaceId,
        type: c.type,
        name: displayName,
        description: c.description ?? '',
        avatarUrl: displayAvatarUrl,
        avatarColor: displayAvatarColor,
        themeColor: (c.themeColor as ThemeColorKey) || 'emerald',
        quickEmoji: c.quickEmoji || '👍',
        inviteCode: c.inviteCode,
        folderKey: c.folderKey,
        folderId: myMem.folderId,
        pinned: myMem.pinned,
        muted: myMem.muted,
        archived: myMem.archived,
        myReadReceiptMode: myMem.readReceiptMode,
        myEffectiveReadReceiptMode: myEffective,
        counterpartyEffectiveMode,
        receiptsSuppressedInList,
        memberCount: modeMap.size,
        onlineCount,
        unreadCount,
        lastMessage,
        updatedAt: c.updatedAt.toISOString(),
        participants: participantsDTO,
      });
    }

    return results;
  } catch (err) {
    throw wrapDbError('listConversationsForUser', err);
  }
}

export async function hydrateMessagesForViewer(
  messageIds: string[],
  conversationId: string,
  viewerId: string,
  onlineUserIds: Set<string>,
): Promise<MessageDTO[]> {
  if (messageIds.length === 0) return [];
  const modeMap = await getEffectiveModeMap(conversationId);

  const msgRows = await db
    .select()
    .from(messages)
    .where(inArray(messages.id, messageIds))
    .orderBy(asc(messages.createdAt), asc(messages.id));

  const attRows = await db
    .select()
    .from(attachments)
    .where(inArray(attachments.messageId, messageIds));

  const reactRows = await db
    .select()
    .from(messageReactions)
    .where(inArray(messageReactions.messageId, messageIds));

  const receiptRows = await db
    .select()
    .from(messageReadReceipts)
    .where(inArray(messageReadReceipts.messageId, messageIds));

  const replyIds = msgRows
    .map((m) => m.replyToId)
    .filter((x): x is string => Boolean(x));
  const replyRows =
    replyIds.length > 0
      ? await db
          .select({
            id: messages.id,
            senderId: messages.senderId,
            type: messages.type,
            content: messages.content,
            deletedAt: messages.deletedAt,
          })
          .from(messages)
          .where(inArray(messages.id, replyIds))
      : [];
  const replyMap = new Map(replyRows.map((r) => [r.id, r]));

  const pollIds = msgRows
    .map((m) => m.pollId)
    .filter((x): x is string => Boolean(x));
  const pollMap = new Map<string, PollDTO>();
  if (pollIds.length > 0) {
    const pRows = await db
      .select()
      .from(polls)
      .where(inArray(polls.id, pollIds));
    const optRows = await db
      .select()
      .from(pollOptions)
      .where(inArray(pollOptions.pollId, pollIds))
      .orderBy(asc(pollOptions.sortOrder));
    const voteRows = await db
      .select()
      .from(pollVotes)
      .where(inArray(pollVotes.pollId, pollIds));

    for (const p of pRows) {
      const pOpts = optRows.filter((o) => o.pollId === p.id);
      const pVotes = voteRows.filter((v) => v.pollId === p.id);
      const totalVotes = pVotes.length;
      const totalVoters = new Set(pVotes.map((v) => v.userId)).size;

      // Compute clean percentages summing nicely
      const options = pOpts.map((o) => {
        const oVotes = pVotes.filter((v) => v.optionId === o.id);
        const percentage =
          totalVotes > 0 ? Math.round((oVotes.length / totalVotes) * 100) : 0;
        return {
          id: o.id,
          pollId: p.id,
          text: o.text,
          sortOrder: o.sortOrder,
          voteCount: oVotes.length,
          percentage,
          votedByMe: oVotes.some((v) => v.userId === viewerId),
          voterIds: oVotes.map((v) => v.userId),
        };
      });

      pollMap.set(p.id, {
        id: p.id,
        messageId: p.messageId,
        question: p.question,
        allowMultiple: p.allowMultiple,
        totalVotes,
        totalVoters,
        options,
      });
    }
  }

  return msgRows.map((m) => {
    const senderInfo = modeMap.get(m.senderId);
    const mAtts: AttachmentDTO[] = attRows
      .filter((a) => a.messageId === m.id)
      .map((a) => ({
        id: a.id,
        messageId: a.messageId,
        url: a.url,
        fileName: a.fileName,
        mimeType: a.mimeType,
        size: a.size,
        thumbnailUrl: a.thumbnailUrl,
        durationMs: a.durationMs,
        dateLabel: a.dateLabel,
        createdAt: a.createdAt.toISOString(),
      }));

    // Group reactions by emoji
    const reactByEmoji = new Map<string, string[]>();
    for (const r of reactRows.filter((x) => x.messageId === m.id)) {
      const list = reactByEmoji.get(r.emoji) ?? [];
      list.push(r.userId);
      reactByEmoji.set(r.emoji, list);
    }
    const reactions: ReactionSummaryDTO[] = [...reactByEmoji.entries()].map(
      ([emoji, userIds]) => ({
        emoji,
        count: userIds.length,
        userIds,
        reactedByMe: userIds.includes(viewerId),
      }),
    );

    const mReceipts = receiptRows
      .filter((x) => x.messageId === m.id)
      .map((x) => ({ userId: x.userId, readAt: x.readAt }));

    const readReceipt = buildReadReceiptSummary(
      m.senderId,
      viewerId,
      mReceipts,
      modeMap,
      onlineUserIds,
    );

    const replyTarget = m.replyToId ? replyMap.get(m.replyToId) : null;

    return {
      id: m.id,
      conversationId: m.conversationId,
      senderId: m.senderId,
      senderName: senderInfo?.displayName ?? 'Team Member',
      senderAvatarColor: senderInfo?.avatarColor ?? '#059669',
      senderRoleTitle: senderInfo?.roleTitle ?? 'Member',
      clientMessageId: m.clientMessageId,
      content: m.deletedAt ? 'This message was deleted' : m.content,
      type: m.type,
      replyToId: m.replyToId,
      replyPreview: replyTarget
        ? {
            id: replyTarget.id,
            senderId: replyTarget.senderId,
            senderName: modeMap.get(replyTarget.senderId)?.displayName ?? 'Member',
            type: replyTarget.type,
            content: replyTarget.deletedAt
              ? 'Message deleted'
              : replyTarget.content,
          }
        : null,
      pollId: m.pollId,
      poll: m.pollId ? pollMap.get(m.pollId) ?? null : null,
      attachments: mAtts,
      reactions,
      readReceipt,
      bookmarked: (m.bookmarkedBy ?? []).includes(viewerId),
      editedAt: m.editedAt ? m.editedAt.toISOString() : null,
      deletedAt: m.deletedAt ? m.deletedAt.toISOString() : null,
      createdAt: m.createdAt.toISOString(),
    };
  });
}

/**
 * Cursor-based message pagination using composite (created_at, id) keyset cursor.
 */
export async function getMessagesCursor(
  conversationId: string,
  viewerId: string,
  onlineUserIds: Set<string>,
  opts: { cursor?: string | null; limit?: number; search?: string } = {},
): Promise<{ messages: MessageDTO[]; nextCursor: string | null; hasMore: boolean }> {
  try {
    const limit = Math.min(Math.max(opts.limit ?? 25, 1), 60);
    const conditions = [eq(messages.conversationId, conversationId)];

    if (opts.cursor) {
      const [tsStr, idStr] = opts.cursor.split('|');
      const cursorDate = new Date(tsStr);
      if (!Number.isNaN(cursorDate.getTime()) && idStr) {
        const keysetCond = or(
          lt(messages.createdAt, cursorDate),
          and(eq(messages.createdAt, cursorDate), lt(messages.id, idStr)),
        );
        if (keysetCond) conditions.push(keysetCond);
      }
    }

    if (opts.search && opts.search.trim()) {
      const term = `%${opts.search.trim().toLowerCase()}%`;
      conditions.push(
        sql`LOWER(${messages.content}) LIKE ${term} AND ${messages.deletedAt} IS NULL`,
      );
    }

    const rawRows = await db
      .select({ id: messages.id, createdAt: messages.createdAt })
      .from(messages)
      .where(and(...conditions))
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(limit + 1);

    const hasMore = rawRows.length > limit;
    const pageRows = hasMore ? rawRows.slice(0, limit) : rawRows;
    const nextCursor =
      hasMore && pageRows.length > 0
        ? `${pageRows[pageRows.length - 1].createdAt.toISOString()}|${pageRows[pageRows.length - 1].id}`
        : null;

    const hydrated = await hydrateMessagesForViewer(
      pageRows.map((r) => r.id),
      conversationId,
      viewerId,
      onlineUserIds,
    );

    return {
      messages: hydrated,
      nextCursor,
      hasMore,
    };
  } catch (err) {
    throw wrapDbError('getMessagesCursor', err);
  }
}

export async function createMessage(params: {
  conversationId: string;
  senderId: string;
  clientMessageId?: string;
  content: string;
  type: MessageType;
  replyToId?: string | null;
  attachments?: Array<{
    url: string;
    fileName: string;
    mimeType: string;
    size: number;
    durationMs?: number;
  }>;
}): Promise<{ id: string; createdAt: Date; deduplicated: boolean }> {
  try {
    const cleanContent = sanitizePlainText(params.content, 4000);

    // Idempotency guard against duplicate client retries
    if (params.clientMessageId) {
      const existing = await db
        .select({ id: messages.id, createdAt: messages.createdAt })
        .from(messages)
        .where(
          and(
            eq(messages.senderId, params.senderId),
            eq(messages.clientMessageId, params.clientMessageId),
          ),
        )
        .limit(1);
      if (existing[0]) {
        return { id: existing[0].id, createdAt: existing[0].createdAt, deduplicated: true };
      }
    }

    const msgId = `msg-${crypto.randomUUID()}`;
    const now = new Date();
    const dateLabel = now.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
    });

    await db.insert(messages).values({
      id: msgId,
      conversationId: params.conversationId,
      senderId: params.senderId,
      clientMessageId: params.clientMessageId ?? null,
      content: cleanContent,
      type: params.type,
      replyToId: params.replyToId ?? null,
      createdAt: now,
    });

    if (params.attachments && params.attachments.length > 0) {
      for (const att of params.attachments) {
        // Accept safe local paths (/src/assets, data:image/..., data:audio/..., blob:) or http(s)
        const safeUrl =
          att.url.startsWith('/') ||
          att.url.startsWith('data:image/') ||
          att.url.startsWith('data:audio/') ||
          att.url.startsWith('voice://') ||
          isSafeHttpUrl(att.url)
            ? att.url
            : '';
        if (!safeUrl) continue;
        await db.insert(attachments).values({
          id: `att-${crypto.randomUUID()}`,
          messageId: msgId,
          url: safeUrl,
          fileName: sanitizePlainText(att.fileName || 'file', 160),
          mimeType: sanitizePlainText(att.mimeType || 'application/octet-stream', 100),
          size: Math.max(0, Math.min(att.size || 0, 50_000_000)),
          thumbnailUrl: att.mimeType.startsWith('image/') ? safeUrl : null,
          durationMs: att.durationMs ?? null,
          dateLabel,
          createdAt: now,
        });
      }
    }

    await db
      .update(conversations)
      .set({ updatedAt: now })
      .where(eq(conversations.id, params.conversationId));

    await db
      .update(conversationParticipants)
      .set({ lastReadAt: now })
      .where(
        and(
          eq(conversationParticipants.conversationId, params.conversationId),
          eq(conversationParticipants.userId, params.senderId),
        ),
      );

    return { id: msgId, createdAt: now, deduplicated: false };
  } catch (err) {
    throw wrapDbError('createMessage', err);
  }
}

export async function editMessage(
  messageId: string,
  userId: string,
  content: string,
): Promise<{ conversationId: string } | null> {
  try {
    const clean = sanitizePlainText(content, 4000);
    if (!clean) return null;
    const updated = await db
      .update(messages)
      .set({ content: clean, editedAt: new Date() })
      .where(and(eq(messages.id, messageId), eq(messages.senderId, userId)))
      .returning({ conversationId: messages.conversationId });
    return updated[0] ?? null;
  } catch (err) {
    throw wrapDbError('editMessage', err);
  }
}

export async function deleteMessage(
  messageId: string,
  userId: string,
): Promise<{ conversationId: string } | null> {
  try {
    const updated = await db
      .update(messages)
      .set({ deletedAt: new Date(), content: 'This message was deleted' })
      .where(and(eq(messages.id, messageId), eq(messages.senderId, userId)))
      .returning({ conversationId: messages.conversationId });
    return updated[0] ?? null;
  } catch (err) {
    throw wrapDbError('deleteMessage', err);
  }
}

export async function toggleBookmark(
  messageId: string,
  userId: string,
): Promise<{ conversationId: string; bookmarked: boolean } | null> {
  try {
    const existing = await db
      .select({
        conversationId: messages.conversationId,
        bookmarkedBy: messages.bookmarkedBy,
      })
      .from(messages)
      .where(eq(messages.id, messageId))
      .limit(1);
    if (!existing[0]) return null;
    const current = existing[0].bookmarkedBy ?? [];
    const has = current.includes(userId);
    const next = has ? current.filter((x) => x !== userId) : [...current, userId];
    await db
      .update(messages)
      .set({ bookmarkedBy: next })
      .where(eq(messages.id, messageId));
    return { conversationId: existing[0].conversationId, bookmarked: !has };
  } catch (err) {
    throw wrapDbError('toggleBookmark', err);
  }
}

export async function toggleReaction(
  messageId: string,
  userId: string,
  emoji: string,
): Promise<{ conversationId: string } | null> {
  try {
    const cleanEmoji = sanitizePlainText(emoji, 16);
    if (!cleanEmoji) return null;

    const msgRow = await db
      .select({ conversationId: messages.conversationId })
      .from(messages)
      .where(eq(messages.id, messageId))
      .limit(1);
    if (!msgRow[0]) return null;

    const existing = await db
      .select({ id: messageReactions.id })
      .from(messageReactions)
      .where(
        and(
          eq(messageReactions.messageId, messageId),
          eq(messageReactions.userId, userId),
          eq(messageReactions.emoji, cleanEmoji),
        ),
      )
      .limit(1);

    if (existing[0]) {
      await db
        .delete(messageReactions)
        .where(eq(messageReactions.id, existing[0].id));
    } else {
      await db
        .insert(messageReactions)
        .values({ messageId, userId, emoji: cleanEmoji })
        .onConflictDoNothing();
    }
    return { conversationId: msgRow[0].conversationId };
  } catch (err) {
    throw wrapDbError('toggleReaction', err);
  }
}

export async function createPollMessage(params: {
  conversationId: string;
  senderId: string;
  question: string;
  options: string[];
  allowMultiple: boolean;
  clientMessageId?: string;
}): Promise<{ messageId: string; pollId: string }> {
  try {
    const cleanQuestion = sanitizePlainText(params.question, 240);
    const cleanOptions = params.options
      .map((o) => sanitizePlainText(o, 100))
      .filter(Boolean)
      .slice(0, 8);
    if (!cleanQuestion || cleanOptions.length < 2) {
      throw new Error('Poll requires a question and at least two options.');
    }

    const msgId = `msg-${crypto.randomUUID()}`;
    const pollId = `poll-${crypto.randomUUID()}`;
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx.insert(messages).values({
        id: msgId,
        conversationId: params.conversationId,
        senderId: params.senderId,
        clientMessageId: params.clientMessageId ?? null,
        content: cleanQuestion,
        type: 'poll',
        pollId,
        createdAt: now,
      });

      await tx.insert(polls).values({
        id: pollId,
        messageId: msgId,
        question: cleanQuestion,
        allowMultiple: params.allowMultiple,
        createdAt: now,
      });

      for (let i = 0; i < cleanOptions.length; i++) {
        await tx.insert(pollOptions).values({
          id: `opt-${crypto.randomUUID().slice(0, 12)}`,
          pollId,
          text: cleanOptions[i],
          sortOrder: i,
        });
      }

      await tx
        .update(conversations)
        .set({ updatedAt: now })
        .where(eq(conversations.id, params.conversationId));
    });

    return { messageId: msgId, pollId };
  } catch (err) {
    throw wrapDbError('createPollMessage', err);
  }
}

/**
 * Casts a poll vote inside a transaction to prevent race-condition double voting.
 * For single-choice polls, replaces prior vote atomically.
 * For multi-choice polls, toggles the selected option safely with unique constraint.
 */
export async function castPollVote(
  pollId: string,
  optionId: string,
  userId: string,
): Promise<{ conversationId: string; messageId: string }> {
  try {
    return await db.transaction(async (tx) => {
      const pRow = await tx
        .select({
          id: polls.id,
          messageId: polls.messageId,
          allowMultiple: polls.allowMultiple,
          conversationId: messages.conversationId,
        })
        .from(polls)
        .innerJoin(messages, eq(messages.id, polls.messageId))
        .where(eq(polls.id, pollId))
        .limit(1);

      if (!pRow[0]) {
        throw new Error('Poll not found.');
      }

      const validOpt = await tx
        .select({ id: pollOptions.id })
        .from(pollOptions)
        .where(and(eq(pollOptions.id, optionId), eq(pollOptions.pollId, pollId)))
        .limit(1);
      if (!validOpt[0]) {
        throw new Error('Invalid poll option.');
      }

      const memberCheck = await tx
        .select({ id: conversationParticipants.id })
        .from(conversationParticipants)
        .where(
          and(
            eq(conversationParticipants.conversationId, pRow[0].conversationId),
            eq(conversationParticipants.userId, userId),
          ),
        )
        .limit(1);
      if (!memberCheck[0]) {
        throw new Error('Not a member of this conversation.');
      }

      const existingSame = await tx
        .select({ id: pollVotes.id })
        .from(pollVotes)
        .where(
          and(
            eq(pollVotes.pollId, pollId),
            eq(pollVotes.optionId, optionId),
            eq(pollVotes.userId, userId),
          ),
        )
        .limit(1);

      if (pRow[0].allowMultiple) {
        if (existingSame[0]) {
          await tx.delete(pollVotes).where(eq(pollVotes.id, existingSame[0].id));
        } else {
          await tx
            .insert(pollVotes)
            .values({ pollId, optionId, userId })
            .onConflictDoNothing();
        }
      } else {
        // Single choice: remove any previous vote by this user for this poll first
        await tx
          .delete(pollVotes)
          .where(and(eq(pollVotes.pollId, pollId), eq(pollVotes.userId, userId)));
        if (!existingSame[0]) {
          await tx
            .insert(pollVotes)
            .values({ pollId, optionId, userId })
            .onConflictDoNothing();
        }
      }

      return {
        conversationId: pRow[0].conversationId,
        messageId: pRow[0].messageId,
      };
    });
  } catch (err) {
    throw wrapDbError('castPollVote', err);
  }
}

/**
 * Authoritative Local Read Receipt marker:
 * ALWAYS updates `last_read_at` for unread badges,
 * ONLY persists & emits `message_read_receipts` if reader's effective mode === 'ON_FOR_ALL'.
 */
export async function markConversationRead(
  conversationId: string,
  readerId: string,
): Promise<{ emitted: boolean; messageIds: string[]; readAt: string }> {
  try {
    const now = new Date();
    // Always advance unread badge cursor locally for the reader
    await db
      .update(conversationParticipants)
      .set({ lastReadAt: now })
      .where(
        and(
          eq(conversationParticipants.conversationId, conversationId),
          eq(conversationParticipants.userId, readerId),
        ),
      );

    // Resolve effective mode at the exact moment of marking read (avoids stale client flag race)
    const modeMap = await getEffectiveModeMap(conversationId);
    const readerInfo = modeMap.get(readerId);
    if (!readerInfo || readerInfo.effective !== 'ON_FOR_ALL') {
      return { emitted: false, messageIds: [], readAt: now.toISOString() };
    }

    // Find recent messages sent by others that don't yet have a receipt from reader
    const candidateMsgs = await db
      .select({ id: messages.id })
      .from(messages)
      .where(
        and(
          eq(messages.conversationId, conversationId),
          sql`${messages.senderId} != ${readerId}`,
          sql`${messages.deletedAt} IS NULL`,
        ),
      )
      .orderBy(desc(messages.createdAt))
      .limit(40);

    const updatedIds: string[] = [];
    for (const m of candidateMsgs) {
      const inserted = await db
        .insert(messageReadReceipts)
        .values({ messageId: m.id, userId: readerId, readAt: now })
        .onConflictDoNothing()
        .returning({ messageId: messageReadReceipts.messageId });
      if (inserted[0]) {
        updatedIds.push(inserted[0].messageId);
      }
    }

    return {
      emitted: updatedIds.length > 0,
      messageIds: updatedIds,
      readAt: now.toISOString(),
    };
  } catch (err) {
    throw wrapDbError('markConversationRead', err);
  }
}

export async function updateParticipantSettings(
  conversationId: string,
  userId: string,
  patch: {
    readReceiptMode?: ChatReadReceiptMode;
    pinned?: boolean;
    muted?: boolean;
    archived?: boolean;
  },
): Promise<void> {
  try {
    const updateSet: Partial<typeof conversationParticipants.$inferInsert> = {};
    if (patch.readReceiptMode !== undefined) {
      updateSet.readReceiptMode = patch.readReceiptMode;
    }
    if (patch.pinned !== undefined) updateSet.pinned = patch.pinned;
    if (patch.muted !== undefined) updateSet.muted = patch.muted;
    if (patch.archived !== undefined) updateSet.archived = patch.archived;

    if (Object.keys(updateSet).length > 0) {
      await db
        .update(conversationParticipants)
        .set(updateSet)
        .where(
          and(
            eq(conversationParticipants.conversationId, conversationId),
            eq(conversationParticipants.userId, userId),
          ),
        );
    }
  } catch (err) {
    throw wrapDbError('updateParticipantSettings', err);
  }
}

export async function updateConversationAppearance(
  conversationId: string,
  patch: { themeColor?: ThemeColorKey; quickEmoji?: string },
): Promise<void> {
  try {
    const updateSet: Partial<typeof conversations.$inferInsert> = {};
    if (patch.themeColor) updateSet.themeColor = patch.themeColor;
    if (patch.quickEmoji) updateSet.quickEmoji = sanitizePlainText(patch.quickEmoji, 16);
    if (Object.keys(updateSet).length > 0) {
      await db
        .update(conversations)
        .set(updateSet)
        .where(eq(conversations.id, conversationId));
    }
  } catch (err) {
    throw wrapDbError('updateConversationAppearance', err);
  }
}

export async function updateGlobalReadReceiptMode(
  userId: string,
  mode: DefaultReadReceiptMode,
): Promise<string[]> {
  try {
    await db
      .update(profiles)
      .set({ defaultReadReceiptMode: mode })
      .where(eq(profiles.id, userId));

    // Return all affected conversation IDs for live broadcast
    const mems = await db
      .select({ conversationId: conversationParticipants.conversationId })
      .from(conversationParticipants)
      .where(eq(conversationParticipants.userId, userId));
    return mems.map((m) => m.conversationId);
  } catch (err) {
    throw wrapDbError('updateGlobalReadReceiptMode', err);
  }
}

export async function updateUserProfile(
  userId: string,
  patch: { displayName?: string; roleTitle?: string; avatarColor?: string },
): Promise<{ id: string; displayName: string; roleTitle: string; avatarColor: string } | null> {
  try {
    const updateData: { displayName?: string; roleTitle?: string; avatarColor?: string } = {};
    if (patch.displayName !== undefined) {
      const clean = sanitizePlainText(patch.displayName, 60);
      if (clean) updateData.displayName = clean;
    }
    if (patch.roleTitle !== undefined) {
      updateData.roleTitle = sanitizePlainText(patch.roleTitle, 80);
    }
    if (patch.avatarColor !== undefined && /^#[0-9a-fA-F]{6}$/.test(patch.avatarColor)) {
      updateData.avatarColor = patch.avatarColor;
    }
    if (Object.keys(updateData).length > 0) {
      await db.update(profiles).set(updateData).where(eq(profiles.id, userId));
    }
    const [row] = await db
      .select({
        id: profiles.id,
        displayName: profiles.displayName,
        roleTitle: profiles.roleTitle,
        avatarColor: profiles.avatarColor,
      })
      .from(profiles)
      .where(eq(profiles.id, userId));
    return row ?? null;
  } catch (err) {
    throw wrapDbError('updateUserProfile', err);
  }
}

export async function createConversation(params: {
  creatorId: string;
  name: string;
  type: 'direct' | 'group' | 'channel';
  folderKey: string;
  memberIds: string[];
}): Promise<string> {
  try {
    const cleanName = sanitizePlainText(params.name, 80);
    if (!cleanName) throw new Error('Conversation name is required.');
    const allMembers = [...new Set([params.creatorId, ...params.memberIds])];

    // Reuse an existing 1-on-1 DM between the same two users instead of duplicating
    if (params.type === 'direct' && allMembers.length === 2) {
      const myConvs = await db
        .select({ conversationId: conversationParticipants.conversationId })
        .from(conversationParticipants)
        .innerJoin(conversations, eq(conversations.id, conversationParticipants.conversationId))
        .where(
          and(
            eq(conversationParticipants.userId, allMembers[0]),
            eq(conversations.type, 'direct'),
          ),
        );
      for (const row of myConvs) {
        const members = await db
          .select({ userId: conversationParticipants.userId })
          .from(conversationParticipants)
          .where(eq(conversationParticipants.conversationId, row.conversationId));
        const ids = members.map((m) => m.userId);
        if (ids.length === 2 && ids.includes(allMembers[0]) && ids.includes(allMembers[1])) {
          return row.conversationId;
        }
      }
    }

    const convId = `conv-${crypto.randomUUID().slice(0, 10)}`;
    const inviteCode = `NX-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

    await db.insert(conversations).values({
      id: convId,
      workspaceId: SEED_WORKSPACE_ID,
      type: params.type,
      name: cleanName,
      description:
        params.type === 'direct'
          ? `Direct conversation`
          : `Team space in ${params.folderKey}`,
      avatarColor: '#059669',
      themeColor: 'emerald',
      quickEmoji: '👍',
      inviteCode,
      folderKey: params.folderKey,
    });

    for (const uid of allMembers) {
      await db.insert(conversationParticipants).values({
        conversationId: convId,
        userId: uid,
        role: uid === params.creatorId ? 'owner' : 'member',
        readReceiptMode: 'INHERIT',
        lastReadAt: new Date(),
      });
    }

    return convId;
  } catch (err) {
    throw wrapDbError('createConversation', err);
  }
}

export async function getSharedMediaForConversation(
  conversationId: string,
): Promise<AttachmentDTO[]> {
  try {
    const rows = await db
      .select({
        id: attachments.id,
        messageId: attachments.messageId,
        url: attachments.url,
        fileName: attachments.fileName,
        mimeType: attachments.mimeType,
        size: attachments.size,
        thumbnailUrl: attachments.thumbnailUrl,
        durationMs: attachments.durationMs,
        dateLabel: attachments.dateLabel,
        createdAt: attachments.createdAt,
      })
      .from(attachments)
      .innerJoin(messages, eq(messages.id, attachments.messageId))
      .where(
        and(
          eq(messages.conversationId, conversationId),
          sql`${messages.deletedAt} IS NULL`,
        ),
      )
      .orderBy(desc(attachments.createdAt));

    return rows.map((a) => ({
      ...a,
      createdAt: a.createdAt.toISOString(),
    }));
  } catch (err) {
    throw wrapDbError('getSharedMediaForConversation', err);
  }
}

export async function listBookmarksForUser(
  userId: string,
): Promise<BookmarkItemDTO[]> {
  try {
    const mems = await db
      .select({ conversationId: conversationParticipants.conversationId })
      .from(conversationParticipants)
      .where(eq(conversationParticipants.userId, userId));
    if (mems.length === 0) return [];
    const convIds = mems.map((m) => m.conversationId);

    const rows = await db
      .select({
        messageId: messages.id,
        conversationId: messages.conversationId,
        conversationName: conversations.name,
        senderName: profiles.displayName,
        senderAvatarColor: profiles.avatarColor,
        type: messages.type,
        content: messages.content,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .innerJoin(conversations, eq(conversations.id, messages.conversationId))
      .innerJoin(profiles, eq(profiles.id, messages.senderId))
      .where(
        and(
          inArray(messages.conversationId, convIds),
          sql`${userId} = ANY(${messages.bookmarkedBy})`,
          sql`${messages.deletedAt} IS NULL`,
        ),
      )
      .orderBy(desc(messages.createdAt));

    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (err) {
    throw wrapDbError('listBookmarksForUser', err);
  }
}

export async function listCallLogsForUser(userId: string): Promise<CallLogDTO[]> {
  try {
    const mems = await db
      .select({ conversationId: conversationParticipants.conversationId })
      .from(conversationParticipants)
      .where(eq(conversationParticipants.userId, userId));
    if (mems.length === 0) return [];
    const convIds = mems.map((m) => m.conversationId);

    const rows = await db
      .select({
        id: callLogs.id,
        conversationId: callLogs.conversationId,
        conversationName: conversations.name,
        conversationAvatarColor: conversations.avatarColor,
        initiatorId: callLogs.initiatorId,
        initiatorName: profiles.displayName,
        mode: callLogs.mode,
        status: callLogs.status,
        durationSec: callLogs.durationSec,
        createdAt: callLogs.createdAt,
      })
      .from(callLogs)
      .innerJoin(conversations, eq(conversations.id, callLogs.conversationId))
      .innerJoin(profiles, eq(profiles.id, callLogs.initiatorId))
      .where(inArray(callLogs.conversationId, convIds))
      .orderBy(desc(callLogs.createdAt))
      .limit(30);

    return rows.map((r) => ({
      ...r,
      mode: r.mode === 'video' ? 'video' : 'voice',
      status:
        r.status === 'missed'
          ? 'missed'
          : r.status === 'ongoing'
            ? 'ongoing'
            : 'completed',
      createdAt: r.createdAt.toISOString(),
    }));
  } catch (err) {
    throw wrapDbError('listCallLogsForUser', err);
  }
}

export async function recordCallLog(
  conversationId: string,
  initiatorId: string,
  mode: 'voice' | 'video',
): Promise<CallLogDTO> {
  try {
    const id = `call-${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date();
    await db.insert(callLogs).values({
      id,
      conversationId,
      initiatorId,
      mode,
      status: 'completed',
      durationSec: 0,
      createdAt: now,
    });
    const conv = await db
      .select({ name: conversations.name, avatarColor: conversations.avatarColor })
      .from(conversations)
      .where(eq(conversations.id, conversationId))
      .limit(1);
    const prof = await db
      .select({ displayName: profiles.displayName })
      .from(profiles)
      .where(eq(profiles.id, initiatorId))
      .limit(1);

    return {
      id,
      conversationId,
      conversationName: conv[0]?.name ?? 'Chat',
      conversationAvatarColor: conv[0]?.avatarColor ?? '#059669',
      initiatorId,
      initiatorName: prof[0]?.displayName ?? 'Member',
      mode,
      status: 'completed',
      durationSec: 0,
      createdAt: now.toISOString(),
    };
  } catch (err) {
    throw wrapDbError('recordCallLog', err);
  }
}
