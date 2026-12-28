import http from 'node:http';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { ensureSeeded } from './src/db/seed.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  castPollVote,
  createConversation,
  createMessage,
  createPollMessage,
  deleteMessage,
  editMessage,
  getConversationParticipantIds,
  getEffectiveModeMap,
  getMessagesCursor,
  getOrCreateFirebaseProfile,
  getSharedMediaForConversation,
  getUserFolders,
  hydrateMessagesForViewer,
  isParticipant,
  listBookmarksForUser,
  listCallLogsForUser,
  listConversationsForUser,
  listProfiles,
  markConversationRead,
  recordCallLog,
  setPresenceStatus,
  toggleBookmark,
  toggleFolderCollapsed,
  toggleReaction,
  updateConversationAppearance,
  updateGlobalReadReceiptMode,
  updateParticipantSettings,
  updateUserProfile,
} from './src/server/chatService.ts';
import { canShareActivitySignal } from './src/shared/types.ts';

const PORT = Number(process.env['PORT'] || 3000);
const isProduction = process.env['NODE_ENV'] === 'production';
const allowedOrigins = (process.env['ALLOWED_ORIGINS'] ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

// Tracks live connected sockets per userId (handles multi-tab cleanly)
const userSockets = new Map<string, Set<string>>();

function getOnlineUserIds(): Set<string> {
  return new Set(userSockets.keys());
}

/**
 * Extracts active userId from Firebase Bearer token (when signed in via Google)
 * or from validated demo-workspace header `x-nexus-user-id`.
 */
async function resolveRequestUserId(req: Request): Promise<string | null> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      try {
        const decoded = await adminAuth.verifyIdToken(token);
        const profile = await getOrCreateFirebaseProfile(
          decoded.uid,
          decoded.email ?? '',
          decoded.name ?? 'Team Member',
        );
        return profile.id;
      } catch (err) {
        console.error('Invalid Firebase ID token:', err);
        return null;
      }
    }
  }

  const demoUserId = req.headers['x-nexus-user-id'];
  if (typeof demoUserId === 'string' && /^user-[a-z0-9-]+$/i.test(demoUserId)) {
    return demoUserId;
  }
  return null;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: allowedOrigins.length > 0 ? { origin: allowedOrigins, credentials: true } : { origin: false },
    maxHttpBufferSize: 10 * 1024 * 1024, // 10MB for inline image/voice attachments
  });

  if (allowedOrigins.length > 0) {
    app.use((req, res, next) => {
      const origin = req.headers.origin;
      if (origin && allowedOrigins.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, x-nexus-user-id',
        );
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      }
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      next();
    });
  }

  app.use(express.json({ limit: '10mb' }));

  // Ensure seeded lazily on first request rather than blocking boot
  const requireSeeded = async (_req: Request, res: Response, next: express.NextFunction) => {
    try {
      await ensureSeeded();
      next();
    } catch (err) {
      console.error('Seed check error:', err);
      res.status(503).json({ error: 'Workspace initializing. Please retry.' });
    }
  };

  // Emit per-viewer hydrated message payload so sender-side privacy masking stays exact!
  const broadcastHydratedMessage = async (
    conversationId: string,
    messageId: string,
    eventName: 'message:created' | 'message:updated',
  ) => {
    const memberIds = await getConversationParticipantIds(conversationId);
    const onlineIds = getOnlineUserIds();
    for (const memberId of memberIds) {
      const sockets = userSockets.get(memberId);
      if (!sockets || sockets.size === 0) continue;
      const hydrated = await hydrateMessagesForViewer(
        [messageId],
        conversationId,
        memberId,
        onlineIds,
      );
      if (hydrated[0]) {
        for (const sid of sockets) {
          io.to(sid).emit(eventName, hydrated[0]);
        }
      }
    }
  };

  // Emit refreshed conversation summary to every participant after privacy/message/meta changes
  const broadcastPrivacyRefresh = async (conversationId: string) => {
    const memberIds = await getConversationParticipantIds(conversationId);
    const onlineIds = getOnlineUserIds();
    for (const memberId of memberIds) {
      const sockets = userSockets.get(memberId);
      if (!sockets || sockets.size === 0) continue;
      const summaries = await listConversationsForUser(memberId, onlineIds);
      const target = summaries.find((s) => s.id === conversationId);
      if (target) {
        for (const sid of sockets) {
          io.to(sid).emit('conversation:updated', target);
        }
      }
    }
  };

  // Re-emit receipt updates for recent messages when privacy settings change live
  const broadcastRecentReceiptsRefresh = async (conversationId: string) => {
    const memberIds = await getConversationParticipantIds(conversationId);
    const onlineIds = getOnlineUserIds();
    for (const memberId of memberIds) {
      const sockets = userSockets.get(memberId);
      if (!sockets || sockets.size === 0) continue;
      const recent = await getMessagesCursor(conversationId, memberId, onlineIds, {
        limit: 30,
      });
      const updates = recent.messages.map((m) => ({
        messageId: m.id,
        readReceipt: m.readReceipt,
      }));
      for (const sid of sockets) {
        io.to(sid).emit('receipts:bulk_updated', { conversationId, updates });
      }
    }
  };

  // =========================================================================
  // REST API ROUTES
  // =========================================================================

  // Profiles list (for instant demo User Switcher & workspace directory)
  app.get('/api/profiles', requireSeeded, async (_req, res) => {
    try {
      const rows = await listProfiles();
      const onlineIds = getOnlineUserIds();
      const profiles = rows.map((r) => ({
        ...r,
        status: onlineIds.has(r.id) ? ('online' as const) : r.status,
      }));
      res.json({ profiles });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Firebase Auth sync endpoint
  app.post('/api/auth/sync', requireSeeded, async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Missing Bearer token' });
        return;
      }
      const token = authHeader.slice('Bearer '.length).trim();
      const decoded = await adminAuth.verifyIdToken(token);
      const profile = await getOrCreateFirebaseProfile(
        decoded.uid,
        decoded.email ?? '',
        decoded.name ?? 'Team Member',
      );
      res.json({ profile });
    } catch (err) {
      console.error('Auth sync error:', err);
      res.status(401).json({ error: 'Invalid sign-in token' });
    }
  });

  // Bootstrap workspace data for active user
  app.get('/api/bootstrap', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'User identity required' });
        return;
      }
      const search = typeof req.query.q === 'string' ? req.query.q : undefined;
      const onlineIds = getOnlineUserIds();
      const [allProfiles, userFolders, convs, bookmarks, calls] = await Promise.all([
        listProfiles(),
        getUserFolders(userId),
        listConversationsForUser(userId, onlineIds, search),
        listBookmarksForUser(userId),
        listCallLogsForUser(userId),
      ]);
      const me = allProfiles.find((p) => p.id === userId) ?? allProfiles[0];
      res.json({
        me,
        profiles: allProfiles.map((p) => ({
          ...p,
          status: onlineIds.has(p.id) ? ('online' as const) : p.status,
        })),
        folders: userFolders,
        conversations: convs,
        bookmarks,
        calls,
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Update global default read receipt mode
  app.patch('/api/me/read-receipt-default', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const parsed = z
        .object({ mode: z.enum(['ON', 'OFF']) })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid read receipt mode' });
        return;
      }
      const affectedConvIds = await updateGlobalReadReceiptMode(
        userId,
        parsed.data.mode,
      );
      for (const cid of affectedConvIds) {
        await broadcastPrivacyRefresh(cid);
        await broadcastRecentReceiptsRefresh(cid);
      }
      res.json({ mode: parsed.data.mode, affectedConversations: affectedConvIds.length });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Update user profile (display name, role/about, avatar color)
  app.patch('/api/me/profile', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const parsed = z
        .object({
          displayName: z.string().min(1).max(60).optional(),
          roleTitle: z.string().max(80).optional(),
          avatarColor: z
            .string()
            .regex(/^#[0-9a-fA-F]{6}$/)
            .optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid profile details' });
        return;
      }
      const updated = await updateUserProfile(userId, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      res.json({ profile: updated });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Toggle folder collapse
  app.patch('/api/folders/:folderId', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const parsed = z.object({ isCollapsed: z.boolean() }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid payload' });
        return;
      }
      await toggleFolderCollapsed(userId, req.params.folderId, parsed.data.isCollapsed);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // List conversations
  app.get('/api/conversations', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const search = typeof req.query.q === 'string' ? req.query.q : undefined;
      const conversations = await listConversationsForUser(
        userId,
        getOnlineUserIds(),
        search,
      );
      res.json({ conversations });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Create new conversation
  app.post('/api/conversations', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const parsed = z
        .object({
          name: z.string().min(1).max(80),
          type: z.enum(['direct', 'group', 'channel']).default('group'),
          folderKey: z.string().min(1).max(40).default('Channels'),
          memberIds: z.array(z.string()).default([]),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid conversation details' });
        return;
      }
      const convId = await createConversation({
        creatorId: userId,
        ...parsed.data,
      });
      await broadcastPrivacyRefresh(convId);
      const list = await listConversationsForUser(userId, getOnlineUserIds());
      const created = list.find((c) => c.id === convId);
      res.status(201).json({ conversation: created });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Cursor-based message history
  app.get('/api/conversations/:id/messages', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const convId = req.params.id;
      if (!(await isParticipant(convId, userId))) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }
      const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : null;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const limit = Number(req.query.limit || 25);
      const page = await getMessagesCursor(convId, userId, getOnlineUserIds(), {
        cursor,
        limit: Number.isFinite(limit) ? limit : 25,
        search,
      });
      res.json(page);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Send message (text / image / file / voice)
  app.post('/api/conversations/:id/messages', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const convId = req.params.id;
      if (!(await isParticipant(convId, userId))) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }
      const parsed = z
        .object({
          clientMessageId: z.string().max(120).optional(),
          content: z.string().max(4000).default(''),
          type: z.enum(['text', 'image', 'file', 'voice']).default('text'),
          replyToId: z.string().nullable().optional(),
          attachments: z
            .array(
              z.object({
                url: z.string().min(1),
                fileName: z.string().max(160),
                mimeType: z.string().max(100),
                size: z.number().nonnegative().max(50_000_000),
                durationMs: z.number().nonnegative().optional(),
              }),
            )
            .optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid message payload' });
        return;
      }
      const created = await createMessage({
        conversationId: convId,
        senderId: userId,
        ...parsed.data,
      });
      const hydrated = await hydrateMessagesForViewer(
        [created.id],
        convId,
        userId,
        getOnlineUserIds(),
      );
      if (!created.deduplicated) {
        await broadcastHydratedMessage(convId, created.id, 'message:created');
        await broadcastPrivacyRefresh(convId);
      }
      res.status(201).json({ message: hydrated[0] });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Create interactive poll message
  app.post('/api/conversations/:id/polls', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const convId = req.params.id;
      if (!(await isParticipant(convId, userId))) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }
      const parsed = z
        .object({
          question: z.string().min(2).max(240),
          options: z.array(z.string().min(1).max(100)).min(2).max(8),
          allowMultiple: z.boolean().default(false),
          clientMessageId: z.string().max(120).optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Poll requires a question and 2–8 options.' });
        return;
      }
      const { messageId } = await createPollMessage({
        conversationId: convId,
        senderId: userId,
        ...parsed.data,
      });
      await broadcastHydratedMessage(convId, messageId, 'message:created');
      await broadcastPrivacyRefresh(convId);
      const hydrated = await hydrateMessagesForViewer(
        [messageId],
        convId,
        userId,
        getOnlineUserIds(),
      );
      res.status(201).json({ message: hydrated[0] });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Cast poll vote
  app.post('/api/polls/:pollId/vote', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const parsed = z.object({ optionId: z.string().min(1) }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid option ID' });
        return;
      }
      const { conversationId, messageId } = await castPollVote(
        req.params.pollId,
        parsed.data.optionId,
        userId,
      );
      await broadcastHydratedMessage(conversationId, messageId, 'message:updated');
      const hydrated = await hydrateMessagesForViewer(
        [messageId],
        conversationId,
        userId,
        getOnlineUserIds(),
      );
      res.json({ message: hydrated[0] });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Edit / Delete / Bookmark / React
  app.patch('/api/messages/:id', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const parsed = z.object({ content: z.string().min(1).max(4000) }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Content required' });
        return;
      }
      const result = await editMessage(req.params.id, userId, parsed.data.content);
      if (!result) {
        res.status(403).json({ error: 'Cannot edit this message' });
        return;
      }
      await broadcastHydratedMessage(result.conversationId, req.params.id, 'message:updated');
      await broadcastPrivacyRefresh(result.conversationId);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/messages/:id', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const result = await deleteMessage(req.params.id, userId);
      if (!result) {
        res.status(403).json({ error: 'Cannot delete this message' });
        return;
      }
      await broadcastHydratedMessage(result.conversationId, req.params.id, 'message:updated');
      await broadcastPrivacyRefresh(result.conversationId);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/messages/:id/bookmark', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const result = await toggleBookmark(req.params.id, userId);
      if (!result) {
        res.status(404).json({ error: 'Message not found' });
        return;
      }
      const hydrated = await hydrateMessagesForViewer(
        [req.params.id],
        result.conversationId,
        userId,
        getOnlineUserIds(),
      );
      res.json({ bookmarked: result.bookmarked, message: hydrated[0] });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/messages/:id/reactions', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const parsed = z.object({ emoji: z.string().min(1).max(16) }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid emoji' });
        return;
      }
      const result = await toggleReaction(req.params.id, userId, parsed.data.emoji);
      if (!result) {
        res.status(404).json({ error: 'Message not found' });
        return;
      }
      await broadcastHydratedMessage(result.conversationId, req.params.id, 'message:updated');
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Mark conversation read (authoritative Local Read Receipt check!)
  app.post('/api/conversations/:id/read', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const convId = req.params.id;
      if (!(await isParticipant(convId, userId))) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }
      const result = await markConversationRead(convId, userId);
      if (result.emitted) {
        await broadcastRecentReceiptsRefresh(convId);
      }
      await broadcastPrivacyRefresh(convId);
      res.json({ emitted: result.emitted, updatedCount: result.messageIds.length });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Per-chat Local Read Receipt / Pin / Mute / Archive settings
  app.patch('/api/conversations/:id/settings', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const convId = req.params.id;
      if (!(await isParticipant(convId, userId))) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }
      const parsed = z
        .object({
          readReceiptMode: z
            .enum(['INHERIT', 'ON_FOR_ALL', 'OFF_FOR_ALL', 'MUTUAL_OFF'])
            .optional(),
          pinned: z.boolean().optional(),
          muted: z.boolean().optional(),
          archived: z.boolean().optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid settings patch' });
        return;
      }
      await updateParticipantSettings(convId, userId, parsed.data);
      // Broadcast live update to BOTH sides with zero flicker
      await broadcastPrivacyRefresh(convId);
      if (parsed.data.readReceiptMode !== undefined) {
        await broadcastRecentReceiptsRefresh(convId);
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Conversation appearance (Change Color / Change Emoji)
  app.patch('/api/conversations/:id/appearance', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const convId = req.params.id;
      if (!(await isParticipant(convId, userId))) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }
      const parsed = z
        .object({
          themeColor: z.enum(['emerald', 'ocean', 'indigo', 'amber', 'rose']).optional(),
          quickEmoji: z.string().min(1).max(16).optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid appearance update' });
        return;
      }
      await updateConversationAppearance(convId, parsed.data);
      await broadcastPrivacyRefresh(convId);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Shared media gallery
  app.get('/api/conversations/:id/media', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      if (!(await isParticipant(req.params.id, userId))) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }
      const media = await getSharedMediaForConversation(req.params.id);
      res.json({ media });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Bookmarks & Calls
  app.get('/api/bookmarks', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const bookmarks = await listBookmarksForUser(userId);
      res.json({ bookmarks });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/calls', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const calls = await listCallLogsForUser(userId);
      res.json({ calls });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/conversations/:id/calls', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const parsed = z.object({ mode: z.enum(['voice', 'video']) }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid call mode' });
        return;
      }
      const call = await recordCallLog(req.params.id, userId, parsed.data.mode);
      res.status(201).json({ call });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // =========================================================================
  // SOCKET.IO REAL-TIME ENGINE
  // =========================================================================
  io.on('connection', (socket) => {
    const rawUserId = socket.handshake.auth?.userId;
    const userId =
      typeof rawUserId === 'string' && /^user-[a-z0-9-]+$/i.test(rawUserId)
        ? rawUserId
        : null;

    if (!userId) {
      socket.disconnect(true);
      return;
    }

    let sockets = userSockets.get(userId);
    const wasOffline = !sockets || sockets.size === 0;
    if (!sockets) {
      sockets = new Set();
      userSockets.set(userId, sockets);
    }
    sockets.add(socket.id);

    socket.data.userId = userId;

    if (wasOffline) {
      void ensureSeeded()
        .then(() => setPresenceStatus(userId, 'online'))
        .then((pres) => {
          io.emit('presence:updated', pres);
        })
        .catch(() => {});
    }

    socket.on('room:join', (conversationId: string) => {
      if (typeof conversationId === 'string' && conversationId.length < 80) {
        socket.join(`conv:${conversationId}`);
      }
    });

    socket.on('room:leave', (conversationId: string) => {
      if (typeof conversationId === 'string' && conversationId.length < 80) {
        socket.leave(`conv:${conversationId}`);
      }
    });

    // Privacy-bundled typing indicator: NEVER emits to peers when either party disables receipts!
    socket.on(
      'typing:update',
      async (payload: { conversationId: string; isTyping: boolean }) => {
        try {
          if (!payload?.conversationId || typeof payload.isTyping !== 'boolean') {
            return;
          }
          const modeMap = await getEffectiveModeMap(payload.conversationId);
          const senderInfo = modeMap.get(userId);
          if (!senderInfo || senderInfo.effective !== 'ON_FOR_ALL') {
            // Suppress typing indicator to prevent privacy leak!
            return;
          }
          for (const [peerId, peerInfo] of modeMap.entries()) {
            if (peerId === userId) continue;
            if (!canShareActivitySignal(peerInfo.effective, senderInfo.effective)) {
              continue;
            }
            const peerSockets = userSockets.get(peerId);
            if (!peerSockets) continue;
            for (const sid of peerSockets) {
              io.to(sid).emit('typing:updated', {
                conversationId: payload.conversationId,
                userId,
                displayName: senderInfo.displayName,
                isTyping: payload.isTyping,
              });
            }
          }
        } catch {
          // Ignore transient typing errors
        }
      },
    );

    socket.on('disconnect', () => {
      const set = userSockets.get(userId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          userSockets.delete(userId);
          void setPresenceStatus(userId, 'offline')
            .then((pres) => {
              io.emit('presence:updated', pres);
            })
            .catch(() => {});
        }
      }
    });
  });

  // =========================================================================
  // VITE MIDDLEWARE (DEV) / STATIC DIST (PROD)
  // =========================================================================
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Atline server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
