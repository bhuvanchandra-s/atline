import http from 'node:http';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { ensureSeeded } from './src/db/seed.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  checkHandleAvailability,
  createSession,
  deleteUserAccount,
  deleteUserSticker,
  ensureAuthSchema,
  findOrCreateOAuthUser,
  followUser,
  getFullProfileById,
  getPublicProfileById,
  listUserStickers,
  loginWithPasscodeServer,
  registerAccount,
  requestServerLoginCode,
  resolveSessionUserId,
  revokeSession,
  saveUserSticker,
  searchRealUsers,
  unfollowUser,
  updateFullUserProfile,
  verifyServerLoginCode,
} from './src/server/authService.ts';
import {
  OAUTH_PROVIDERS,
  OAUTH_STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  getOAuthRedirectUri,
  getProviderCredentials,
  isAllowedOAuthOrigin,
  isValidOAuthProvider,
  renderOAuthCallbackHtml,
} from './src/server/oauthHelpers.ts';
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
} from './src/server/chatService.ts';
import { canShareActivitySignal } from './src/shared/types.ts';

const PORT = Number(process.env['PORT'] || 3000);
const isProduction = process.env['NODE_ENV'] === 'production';
const allowedOrigins = (process.env['ALLOWED_ORIGINS'] ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const SEED_DEMO_IDS = new Set([
  'user-elena',
  'user-marcus',
  'user-priya',
  'user-daniel',
  'user-sofia',
]);
const SESSION_COOKIE_NAME = 'atline_session';

// Tracks live connected sockets per userId (handles multi-tab cleanly)
const userSockets = new Map<string, Set<string>>();

function getOnlineUserIds(): Set<string> {
  return new Set(userSockets.keys());
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function setSessionCookie(res: Response, token: string): void {
  const isHttpsEnv = isProduction || (process.env['APP_URL'] ?? '').startsWith('https://');
  const base = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Max-Age=${30 * 24 * 60 * 60}`;
  const attrs = isHttpsEnv ? '; Secure; SameSite=None' : '; SameSite=Lax';
  res.setHeader('Set-Cookie', `${base}${attrs}`);
}

function clearSessionCookie(res: Response): void {
  const isHttpsEnv = isProduction || (process.env['APP_URL'] ?? '').startsWith('https://');
  const base = `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0`;
  const attrs = isHttpsEnv ? '; Secure; SameSite=None' : '; SameSite=Lax';
  res.setHeader('Set-Cookie', `${base}${attrs}`);
}

function setOAuthStateCookie(res: Response, nonce: string, pathScope: string): void {
  const isHttpsEnv = isProduction || (process.env['APP_URL'] ?? '').startsWith('https://');
  const base = `${OAUTH_STATE_COOKIE_NAME}=${encodeURIComponent(nonce)}; Path=${pathScope}; HttpOnly; Max-Age=600`;
  const attrs = isHttpsEnv ? '; Secure; SameSite=None' : '; SameSite=Lax';
  res.append('Set-Cookie', `${base}${attrs}`);
}

function clearOAuthStateCookie(res: Response, pathScope: string): void {
  const isHttpsEnv = isProduction || (process.env['APP_URL'] ?? '').startsWith('https://');
  const base = `${OAUTH_STATE_COOKIE_NAME}=; Path=${pathScope}; HttpOnly; Max-Age=0`;
  const attrs = isHttpsEnv ? '; Secure; SameSite=None' : '; SameSite=Lax';
  res.append('Set-Cookie', `${base}${attrs}`);
}

function isOriginAllowed(origin?: string): boolean {
  if (!origin) return true;
  if (isAllowedOAuthOrigin(origin, allowedOrigins)) return true;
  if (allowedOrigins.length === 0) return !isProduction;
  return allowedOrigins.includes(origin);
}

/**
 * Extracts active userId from:
 * 1) Server-issued opaque Bearer session token (PostgreSQL `auth_sessions`)
 * 2) Firebase ID Bearer token (when signed in via Google)
 * 3) HttpOnly `atline_session` cookie (with Origin check on mutating requests)
 * 4) `x-nexus-user-id` header ONLY for seeded demo workspace accounts
 */
async function resolveRequestUserId(req: Request): Promise<string | null> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      const sessionUserId = await resolveSessionUserId(token).catch(() => null);
      if (sessionUserId) return sessionUserId;
      try {
        const decoded = await adminAuth.verifyIdToken(token);
        const profile = await getOrCreateFirebaseProfile(
          decoded.uid,
          decoded.email ?? '',
          decoded.name ?? 'Team Member',
        );
        return profile.id;
      } catch (err) {
        console.error('Invalid Bearer token:', err);
        return null;
      }
    }
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
    if (isMutation && !isOriginAllowed(req.headers.origin)) {
      return null;
    }
    const sessionUserId = await resolveSessionUserId(cookieToken).catch(() => null);
    if (sessionUserId) return sessionUserId;
  }

  const demoUserId = req.headers['x-nexus-user-id'];
  if (typeof demoUserId === 'string' && SEED_DEMO_IDS.has(demoUserId)) {
    return demoUserId;
  }
  return null;
}

function sendRouteError(res: Response, err: unknown): void {
  const e = err as { status?: number; message?: string };
  const status = typeof e?.status === 'number' && e.status >= 400 && e.status < 600 ? e.status : 500;
  res.status(status).json({ error: e?.message || 'Unexpected server error' });
}

async function startServer() {
  const app = express();
  // Trust reverse proxy headers (Nginx / Render) so Secure cookies emit reliably
  app.set('trust proxy', 1);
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

  // Ensure seeded & multi-user auth columns exist lazily on first request
  const requireSeeded = async (_req: Request, res: Response, next: express.NextFunction) => {
    try {
      await ensureSeeded();
      await ensureAuthSchema();
      next();
    } catch (err) {
      console.error('Seed/schema check error:', err);
      res.status(503).json({ error: 'Workspace initializing. Please retry.' });
    }
  };

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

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

  // Profiles list (seeded demo profiles only — prevents leaking real users' private emails)
  app.get('/api/profiles', requireSeeded, async (_req, res) => {
    try {
      const rows = await listProfiles();
      const onlineIds = getOnlineUserIds();
      const demoProfiles = rows
        .filter((r) => SEED_DEMO_IDS.has(r.id))
        .map((r) => ({
          ...r,
          status: onlineIds.has(r.id) ? ('online' as const) : r.status,
        }));
      res.json({ profiles: demoProfiles });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  // Register a real persistent PostgreSQL account
  app.post('/api/auth/register', requireSeeded, async (req, res) => {
    try {
      const parsed = z
        .object({
          email: z.string().email().max(160),
          handle: z.string().min(2).max(40),
          displayName: z.string().min(1).max(60),
          passcode: z.string().min(4).max(120),
          accountType: z.enum(['personal', 'business']).default('personal'),
          phoneNumber: z.string().max(30).optional(),
          website: z.string().max(200).optional(),
          bio: z.string().max(140).optional(),
          gender: z.enum(['', 'male', 'female', 'other']).optional(),
          avatarUrl: z.string().max(2_600_000).optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Please fill in a valid email, @handle, and passcode (4+ chars).' });
        return;
      }
      const { token, profile } = await registerAccount(parsed.data);
      setSessionCookie(res, token);
      res.status(201).json({ token, profile });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  // Log in with @handle, email, or phone + passcode
  app.post('/api/auth/login', requireSeeded, async (req, res) => {
    try {
      const parsed = z
        .object({
          identifier: z.string().min(1).max(160),
          passcode: z.string().min(1).max(120),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Enter your @handle, email, or phone and your passcode.' });
        return;
      }
      const { token, profile } = await loginWithPasscodeServer(
        parsed.data.identifier,
        parsed.data.passcode,
      );
      setSessionCookie(res, token);
      res.json({ token, profile });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  // Request a 6-digit login code for email or phone
  app.post('/api/auth/code/request', requireSeeded, async (req, res) => {
    try {
      const parsed = z
        .object({ identifier: z.string().min(1).max(160) })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Enter your email address or phone number.' });
        return;
      }
      const result = await requestServerLoginCode(parsed.data.identifier);
      res.json(result);
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  // Verify 6-digit login code and start a persistent session
  app.post('/api/auth/code/verify', requireSeeded, async (req, res) => {
    try {
      const parsed = z
        .object({
          identifier: z.string().min(1).max(160),
          code: z.string().min(4).max(12),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Enter the 6-digit login code.' });
        return;
      }
      const { token, profile } = await verifyServerLoginCode(
        parsed.data.identifier,
        parsed.data.code,
      );
      setSessionCookie(res, token);
      res.json({ token, profile });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  // Restore active session cleanly without triggering error toasts on Login page
  app.get('/api/auth/me', requireSeeded, async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      const bearer = authHeader?.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : '';
      const cookies = parseCookies(req.headers.cookie);
      const token = bearer || cookies[SESSION_COOKIE_NAME] || '';
      if (!token) {
        res.status(401).json({ error: 'Not signed in' });
        return;
      }
      const userId = await resolveSessionUserId(token).catch(() => null);
      if (!userId) {
        res.status(401).json({ error: 'Session expired' });
        return;
      }
      const profile = await getFullProfileById(userId, getOnlineUserIds());
      if (!profile) {
        res.status(401).json({ error: 'Account not found' });
        return;
      }
      res.json({ token: bearer || undefined, profile });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  // Revoke session & clear HttpOnly cookie (enforce Origin when cookie-authenticated)
  app.post('/api/auth/logout', requireSeeded, async (req, res) => {
    try {
      const cookies = parseCookies(req.headers.cookie);
      const authHeader = req.headers.authorization;
      if (cookies[SESSION_COOKIE_NAME] && !authHeader?.startsWith('Bearer ')) {
        if (!isOriginAllowed(req.headers.origin)) {
          res.status(403).json({ error: 'Forbidden origin' });
          return;
        }
      }
      if (authHeader?.startsWith('Bearer ')) {
        await revokeSession(authHeader.slice('Bearer '.length).trim());
      }
      if (cookies[SESSION_COOKIE_NAME]) {
        await revokeSession(cookies[SESSION_COOKIE_NAME]);
      }
      clearSessionCookie(res);
      res.json({ ok: true });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  // Return configured status for social OAuth providers (no secrets exposed)
  app.get('/api/auth/oauth/providers', (_req, res) => {
    const providers = (Object.keys(OAUTH_PROVIDERS) as Array<keyof typeof OAUTH_PROVIDERS>).map((id) => {
      const cfg = OAUTH_PROVIDERS[id];
      const creds = getProviderCredentials(id);
      return {
        id: cfg.id,
        label: cfg.label,
        businessTag: cfg.businessTag ?? false,
        configured: creds.configured,
      };
    });
    res.json({ providers });
  });

  // Generate provider authorization URL for popup OAuth flow
  app.get('/api/auth/oauth/:provider/url', (req, res) => {
    const rawProvider = String(req.params.provider || '').toLowerCase();
    if (!isValidOAuthProvider(rawProvider)) {
      res.status(400).json({ error: 'Unsupported sign-in provider.' });
      return;
    }
    const cfg = OAUTH_PROVIDERS[rawProvider];
    const creds = getProviderCredentials(rawProvider);
    if (!creds.configured) {
      res.status(503).json({
        error: `${cfg.label} sign-in requires ${cfg.clientIdEnv} and ${cfg.clientSecretEnv} configured in Settings > Secrets (or Render env vars).`,
      });
      return;
    }

    const accountType: 'personal' | 'business' =
      req.query.accountType === 'business' ? 'business' : 'personal';
    const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const returnOrigin = reqOrigin && isOriginAllowed(reqOrigin) ? reqOrigin : undefined;
    const { state, nonce, codeChallenge } = createOAuthState(rawProvider, accountType, returnOrigin);
    const redirectUri = getOAuthRedirectUri(rawProvider);

    setOAuthStateCookie(res, nonce, `/auth/callback/${rawProvider}`);

    const params = new URLSearchParams({
      client_id: creds.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: cfg.scope,
      state,
    });
    if (rawProvider === 'github') {
      params.set('code_challenge', codeChallenge);
      params.set('code_challenge_method', 'S256');
    }
    res.json({ url: `${cfg.authorizeUrl}?${params.toString()}` });
  });

  // OAuth callback handlers (register with and without trailing slash)
  app.get(['/auth/callback/:provider', '/auth/callback/:provider/'], requireSeeded, async (req, res) => {
    const rawProvider = String(req.params.provider || '').toLowerCase();
    if (!isValidOAuthProvider(rawProvider)) {
      res.status(400).type('html').send(renderOAuthCallbackHtml(false, 'Unsupported provider'));
      return;
    }
    const cfg = OAUTH_PROVIDERS[rawProvider];
    const creds = getProviderCredentials(rawProvider);
    const cookies = parseCookies(req.headers.cookie);
    const nonceCookie = cookies[OAUTH_STATE_COOKIE_NAME];
    clearOAuthStateCookie(res, `/auth/callback/${rawProvider}`);

    const errorParam = typeof req.query.error === 'string' ? req.query.error : undefined;
    const code = typeof req.query.code === 'string' ? req.query.code : undefined;
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;

    if (errorParam || !code) {
      res.status(400).type('html').send(renderOAuthCallbackHtml(false, errorParam || 'Sign-in cancelled.'));
      return;
    }
    const stateEntry = consumeOAuthState(rawProvider, state, nonceCookie);
    if (!stateEntry) {
      res.status(400).type('html').send(renderOAuthCallbackHtml(false, 'Invalid or expired sign-in state. Please try again.'));
      return;
    }
    if (!creds.configured) {
      res.status(500).type('html').send(renderOAuthCallbackHtml(false, `${cfg.label} credentials are missing on the server.`, stateEntry.returnOrigin));
      return;
    }

    try {
      const redirectUri = getOAuthRedirectUri(rawProvider);
      const tokenBody = new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        code,
        redirect_uri: redirectUri,
      });
      if (rawProvider === 'github') {
        tokenBody.set('code_verifier', stateEntry.codeVerifier);
      }

      const tokenResp = await fetch(cfg.tokenUrl, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: tokenBody,
      });
      const tokenJson = (await tokenResp.json()) as {
        access_token?: string;
        error?: string;
        error_description?: string;
      };
      if (!tokenResp.ok || !tokenJson.access_token) {
        throw new Error(tokenJson.error_description || tokenJson.error || 'Token exchange failed');
      }

      const accessToken = tokenJson.access_token;
      let providerUserId = '';
      let email: string | null = null;
      let displayName = '';
      let preferredHandle: string | null = null;
      let avatarUrl: string | null = null;

      {
        const meResp = await fetch('https://api.github.com/user', {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'Atline-App',
          },
        });
        if (!meResp.ok) throw new Error('Could not fetch GitHub profile');
        const profile = (await meResp.json()) as {
          id?: number;
          login?: string;
          name?: string;
          email?: string;
          avatar_url?: string;
        };
        providerUserId = String(profile.id || '');
        preferredHandle = profile.login || profile.name || 'github.user';
        displayName = profile.name || profile.login || 'GitHub Member';
        email = profile.email || null;
        avatarUrl = profile.avatar_url || null;
        if (!email) {
          const emailResp = await fetch('https://api.github.com/user/emails', {
            headers: {
              Authorization: `Bearer ${accessToken}`,
              Accept: 'application/vnd.github+json',
              'User-Agent': 'Atline-App',
            },
          });
          if (emailResp.ok) {
            const emails = (await emailResp.json()) as Array<{
              email: string;
              primary: boolean;
              verified: boolean;
            }>;
            const primary = emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified);
            if (primary) email = primary.email;
          }
        }
      }

      if (!providerUserId) {
        throw new Error(`Missing ${cfg.label} user identifier`);
      }

      const { token } = await findOrCreateOAuthUser({
        provider: rawProvider,
        providerUserId,
        email,
        displayName,
        preferredHandle,
        avatarUrl,
        accountType: stateEntry.accountType,
      });
      setSessionCookie(res, token);
      res.type('html').send(renderOAuthCallbackHtml(true, undefined, stateEntry.returnOrigin));
    } catch (err) {
      console.error(`${rawProvider} OAuth callback error:`, err);
      // Avoid 502/503/504 (Nginx proxy intercepts those with warmup.html)
      res.status(500).type('html').send(renderOAuthCallbackHtml(false, 'Could not complete social sign-in.'));
    }
  });

  // Live @handle availability check + smart Instagram-style suggestions
  app.get('/api/handles/check', requireSeeded, async (req, res) => {
    try {
      const handle = typeof req.query.handle === 'string' ? req.query.handle : '';
      const userId = await resolveRequestUserId(req).catch(() => null);
      const result = await checkHandleAvailability(handle, userId);
      res.json(result);
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  // Public profile view (never leaks private email, phone, or exact metadata)
  app.get('/api/users/:userId/profile', requireSeeded, async (req, res) => {
    try {
      const viewerId = await resolveRequestUserId(req);
      if (!viewerId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const profile = await getPublicProfileById(req.params.userId, getOnlineUserIds(), viewerId);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      res.json({ profile });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  // Follow user (idempotent)
  app.post('/api/users/:userId/follow', requireSeeded, async (req, res) => {
    try {
      const viewerId = await resolveRequestUserId(req);
      if (!viewerId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const targetId = String(req.params.userId || '').trim();
      if (!targetId || targetId === viewerId) {
        res.status(400).json({ error: 'Cannot follow this account.' });
        return;
      }
      await followUser(viewerId, targetId);
      const profile = await getPublicProfileById(targetId, getOnlineUserIds(), viewerId);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      res.json({ profile });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  // Unfollow user (idempotent)
  app.delete('/api/users/:userId/follow', requireSeeded, async (req, res) => {
    try {
      const viewerId = await resolveRequestUserId(req);
      if (!viewerId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const targetId = String(req.params.userId || '').trim();
      await unfollowUser(viewerId, targetId);
      const profile = await getPublicProfileById(targetId, getOnlineUserIds(), viewerId);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      res.json({ profile });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  // Live PostgreSQL friend search by @handle, display name, email, or phone digits
  // Never leaks another user's private email or raw phone number!
  app.get('/api/users/search', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const users = await searchRealUsers(userId, q, getOnlineUserIds());
      res.json({ users });
    } catch (err) {
      sendRouteError(res, err);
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
      const fullProfile = await getFullProfileById(profile.id, getOnlineUserIds());
      const sessionToken = await createSession(profile.id);
      setSessionCookie(res, sessionToken);
      res.json({ token: sessionToken, profile: fullProfile ?? profile });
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
      const [meFull, allProfiles, userFolders, convs, bookmarks, calls] = await Promise.all([
        getFullProfileById(userId, onlineIds),
        listProfiles(),
        getUserFolders(userId),
        listConversationsForUser(userId, onlineIds, search),
        listBookmarksForUser(userId),
        listCallLogsForUser(userId),
      ]);
      const isDemo = SEED_DEMO_IDS.has(userId);
      const me = meFull ?? allProfiles.find((p) => p.id === userId) ?? allProfiles[0];
      const peerIdsInConvs = new Set<string>();
      for (const c of convs) {
        for (const p of c.participants) peerIdsInConvs.add(p.userId);
      }

      // Real users only see themselves (full) + conversation peers (without private email/phone)
      // Demo users see seeded demo accounts
      const visibleProfiles = allProfiles
        .filter((p) =>
          isDemo
            ? SEED_DEMO_IDS.has(p.id)
            : p.id === userId || (!SEED_DEMO_IDS.has(p.id) && peerIdsInConvs.has(p.id)),
        )
        .map((p) => ({
          ...p,
          email: p.id === userId || isDemo ? p.email : '',
          phoneNumber: p.id === userId ? p.phoneNumber : null,
          status: onlineIds.has(p.id) ? ('online' as const) : p.status,
        }));

      res.json({
        me,
        profiles: visibleProfiles,
        folders: userFolders,
        conversations: convs,
        bookmarks,
        calls,
      });
    } catch (err) {
      sendRouteError(res, err);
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
      sendRouteError(res, err);
    }
  });

  // Update user profile (all canonical fields stored in PostgreSQL)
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
          handle: z.string().min(2).max(40).optional(),
          email: z.string().email().max(160).optional(),
          phoneNumber: z.string().max(30).nullable().optional(),
          bio: z.string().max(140).optional(),
          gender: z.enum(['', 'male', 'female', 'other']).optional(),
          accountType: z.enum(['personal', 'business']).optional(),
          website: z.string().max(200).optional(),
          avatarUrl: z.string().max(2_600_000).nullable().optional(),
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
      const updated = await updateFullUserProfile(userId, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      // Refresh peer conversation headers/avatars live
      const myConvs = await listConversationsForUser(userId, getOnlineUserIds());
      for (const c of myConvs) {
        void broadcastPrivacyRefresh(c.id).catch(() => {});
      }
      res.json({ profile: updated });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  // Permanently delete the authenticated user's real account & cascade data
  app.delete('/api/me/account', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      await deleteUserAccount(userId);
      const sockets = userSockets.get(userId);
      if (sockets) {
        for (const sid of sockets) {
          io.to(sid).emit('account:deleted', { userId });
        }
        userSockets.delete(userId);
      }
      clearSessionCookie(res);
      res.json({ ok: true });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  // Personal saved & custom created stickers (WhatsApp-style)
  app.get('/api/stickers', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const stickers = await listUserStickers(userId);
      res.json({ stickers });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  app.post('/api/stickers', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const parsed = z
        .object({
          label: z.string().min(1).max(40).default('Sticker'),
          packId: z.string().max(32).optional(),
          imageUrl: z.string().min(10).max(2_600_000),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid sticker payload.' });
        return;
      }
      const sticker = await saveUserSticker(userId, parsed.data);
      res.status(201).json({ sticker });
    } catch (err) {
      sendRouteError(res, err);
    }
  });

  app.delete('/api/stickers/:id', requireSeeded, async (req, res) => {
    try {
      const userId = await resolveRequestUserId(req);
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const ok = await deleteUserSticker(userId, req.params.id);
      if (!ok) {
        res.status(404).json({ error: 'Sticker not found' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      sendRouteError(res, err);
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
  io.on('connection', async (socket) => {
    let userId: string | null = null;
    const rawToken = socket.handshake.auth?.token;
    if (typeof rawToken === 'string' && rawToken.length >= 16) {
      userId = await resolveSessionUserId(rawToken).catch(() => null);
    }
    if (!userId) {
      const cookies = parseCookies(socket.handshake.headers.cookie);
      if (cookies[SESSION_COOKIE_NAME]) {
        userId = await resolveSessionUserId(cookies[SESSION_COOKIE_NAME]).catch(() => null);
      }
    }
    if (!userId) {
      const rawUserId = socket.handshake.auth?.userId;
      if (typeof rawUserId === 'string' && SEED_DEMO_IDS.has(rawUserId)) {
        userId = rawUserId;
      }
    }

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

  void ensureAuthSchema().catch((err) => {
    console.warn('Initial auth schema check deferred:', (err as Error).message);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Atline server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
