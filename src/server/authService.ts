import crypto from 'node:crypto';
import { and, desc, eq, gt, ilike, ne, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { authSessions, folders, profiles, userFollows, userPresence, userStickers } from '../db/schema.ts';
import { SEED_FOLDER_DEFS } from '../db/seed.ts';
import type { MutualUserPreviewDTO, ProfileDTO, PublicProfileFullDTO, PublicUserSearchDTO, StickerDTO } from '../shared/types.ts';

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const SEED_IDS = ['user-elena', 'user-marcus', 'user-priya', 'user-daniel', 'user-sofia'];

let authSchemaReady: Promise<void> | null = null;

/**
 * Ensures the live PostgreSQL database (Neon or local) has the multi-user auth
 * columns and sessions table even before a manual drizzle-kit push.
 */
export async function ensureAuthSchema(): Promise<void> {
  if (authSchemaReady) return authSchemaReady;
  authSchemaReady = (async () => {
    await db.execute(sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS handle text`);
    await db.execute(sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone_number text`);
    await db.execute(sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS gender text DEFAULT ''`);
    await db.execute(sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS account_type text NOT NULL DEFAULT 'personal'`);
    await db.execute(sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS website text DEFAULT ''`);
    await db.execute(sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS passcode_hash text`);
    await db.execute(sql`ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_seeded_demo boolean NOT NULL DEFAULT false`);
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS profiles_handle_unique_idx ON profiles (handle) WHERE handle IS NOT NULL`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS auth_sessions (
        token_hash text PRIMARY KEY,
        user_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        expires_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS user_stickers (
        id text PRIMARY KEY,
        user_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        label text NOT NULL DEFAULT 'Sticker',
        pack_id text NOT NULL DEFAULT 'custom',
        image_url text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS user_stickers_user_idx ON user_stickers (user_id, created_at)`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS user_follows (
        id serial PRIMARY KEY,
        follower_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        following_id text NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS user_follows_unique_idx ON user_follows (follower_id, following_id)`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS user_follows_following_idx ON user_follows (following_id)`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS user_follows_follower_idx ON user_follows (follower_id)`);

    // Tag seeded demo accounts clearly & assign stable handles if missing
    const seedHandles: Array<[string, string]> = [
      ['user-elena', 'elena.rostova'],
      ['user-marcus', 'marcus.chen'],
      ['user-priya', 'priya.nair'],
      ['user-daniel', 'daniel.brooks'],
      ['user-sofia', 'sofia.alvarez'],
    ];
    for (const [id, h] of seedHandles) {
      await db.execute(
        sql`UPDATE profiles SET is_seeded_demo = true, handle = COALESCE(handle, ${h}) WHERE id = ${id}`,
      );
    }
  })().catch((err) => {
    authSchemaReady = null;
    throw err;
  });
  return authSchemaReady;
}

export function normalizeHandle(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9._]+/g, '.')
    .replace(/\.{2,}/g, '.')
    .replace(/^[._]+|[._]+$/g, '')
    .slice(0, 32);
}

export function normalizePhoneDigits(raw?: string | null): string {
  return (raw ?? '').replace(/\D+/g, '');
}

export function isValidAvatarDataOrUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:image/') && trimmed.length <= 2_500_000) return trimmed;
  if (/^https?:\/\//i.test(trimmed) && trimmed.length <= 1024) return trimmed;
  return null;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasscode(passcode: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = crypto.scryptSync(passcode, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export async function createSession(userId: string): Promise<string> {
  await ensureAuthSchema();
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(authSessions).values({ tokenHash, userId, expiresAt });
  return token;
}

export async function resolveSessionUserId(token: string): Promise<string | null> {
  await ensureAuthSchema();
  if (!token || token.length < 16) return null;
  const tokenHash = hashToken(token);
  const [row] = await db
    .select({ userId: authSessions.userId })
    .from(authSessions)
    .where(and(eq(authSessions.tokenHash, tokenHash), gt(authSessions.expiresAt, new Date())))
    .limit(1);
  return row?.userId ?? null;
}

export async function revokeSession(token: string): Promise<void> {
  await ensureAuthSchema();
  if (!token) return;
  await db.delete(authSessions).where(eq(authSessions.tokenHash, hashToken(token)));
}

function rowToProfileDTO(
  row: {
    id: string;
    email: string;
    handle: string | null;
    displayName: string;
    roleTitle: string;
    phoneNumber: string | null;
    gender: string | null;
    accountType: string;
    website: string | null;
    isSeededDemo: boolean;
    avatarUrl: string | null;
    avatarColor: string;
    bio: string | null;
    defaultReadReceiptMode: 'ON' | 'OFF';
    status?: 'online' | 'away' | 'offline' | null;
    lastSeen?: Date | null;
  },
  onlineIds?: Set<string>,
): ProfileDTO {
  const fallbackHandle = normalizeHandle(row.displayName) || 'member';
  return {
    id: row.id,
    email: row.email,
    handle: row.handle || fallbackHandle,
    displayName: row.displayName,
    roleTitle: row.roleTitle,
    phoneNumber: row.phoneNumber ?? null,
    gender: row.gender ?? '',
    accountType: row.accountType === 'business' ? 'business' : 'personal',
    website: row.website ?? '',
    isSeededDemo: row.isSeededDemo,
    avatarUrl: row.avatarUrl,
    avatarColor: row.avatarColor,
    bio: row.bio ?? '',
    defaultReadReceiptMode: row.defaultReadReceiptMode,
    status: onlineIds?.has(row.id) ? 'online' : (row.status ?? 'offline'),
    lastSeen: row.lastSeen ? row.lastSeen.toISOString() : null,
  };
}

export async function getFullProfileById(
  userId: string,
  onlineIds?: Set<string>,
): Promise<ProfileDTO | null> {
  await ensureAuthSchema();
  const [row] = await db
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
    .where(eq(profiles.id, userId))
    .limit(1);
  return row ? rowToProfileDTO(row, onlineIds) : null;
}

const AVATAR_COLORS = ['#111111', '#4F46E5', '#0D9488', '#2563EB', '#D97706', '#E11D48', '#7C3AED'];

export async function registerAccount(params: {
  email: string;
  handle: string;
  displayName: string;
  passcode: string;
  accountType: 'personal' | 'business';
  phoneNumber?: string;
  website?: string;
  bio?: string;
  gender?: string;
  avatarUrl?: string;
}): Promise<{ token: string; profile: ProfileDTO }> {
  await ensureAuthSchema();
  const email = params.email.trim().toLowerCase();
  const handle = normalizeHandle(params.handle || params.displayName || email.split('@')[0]);
  if (handle.length < 3) {
    throw Object.assign(new Error('Handle must be at least 3 letters or numbers.'), { status: 400 });
  }
  const displayName = params.displayName.trim().slice(0, 60) || handle;
  const phoneDigits = normalizePhoneDigits(params.phoneNumber);
  const cleanPhone = params.phoneNumber?.trim() && phoneDigits.length >= 7 ? params.phoneNumber.trim().slice(0, 24) : null;
  const website = params.website?.trim().slice(0, 200) ?? '';
  const bio = params.bio?.trim().slice(0, 140) ?? '';
  const gender = params.gender === 'male' || params.gender === 'female' || params.gender === 'other' ? params.gender : '';
  const avatarUrl = isValidAvatarDataOrUrl(params.avatarUrl);

  // Check uniqueness on email and handle
  const existingEmail = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.email, email))
    .limit(1);
  if (existingEmail.length > 0) {
    throw Object.assign(new Error('An account with that email already exists. Log in instead.'), {
      status: 409,
    });
  }

  const existingHandle = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.handle, handle))
    .limit(1);
  if (existingHandle.length > 0) {
    throw Object.assign(new Error(`@${handle} is already taken. Try another handle.`), {
      status: 409,
    });
  }

  const userId = `user-${crypto.randomUUID().slice(0, 12)}`;
  const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  const roleTitle =
    params.accountType === 'business'
      ? `Business${website ? ` · ${website}` : ` · @${handle}`}`
      : `@${handle}`;

  await db.insert(profiles).values({
    id: userId,
    email,
    handle,
    displayName,
    roleTitle,
    phoneNumber: cleanPhone,
    gender: params.accountType === 'personal' ? gender : '',
    accountType: params.accountType,
    website: params.accountType === 'business' ? website : '',
    passcodeHash: hashPasscode(params.passcode),
    isSeededDemo: false,
    avatarUrl,
    avatarColor: color,
    bio,
    defaultReadReceiptMode: 'ON',
  });

  await db.insert(userPresence).values({ userId, status: 'online', lastSeen: new Date() });

  // Create default folders for the new user
  for (const def of SEED_FOLDER_DEFS) {
    await db.insert(folders).values({
      id: `fld-${userId}-${def.key.toLowerCase()}`,
      userId,
      name: def.name,
      icon: def.icon,
      sortOrder: def.sortOrder,
      isCollapsed: false,
    });
  }

  const token = await createSession(userId);
  const profile = (await getFullProfileById(userId, new Set([userId])))!;
  return { token, profile };
}

export async function findRealAccountByIdentifier(identifier: string) {
  await ensureAuthSchema();
  const raw = identifier.trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  const cleanHandle = normalizeHandle(raw);
  const digits = normalizePhoneDigits(raw);

  const conditions = [eq(profiles.email, lower)];
  if (cleanHandle.length >= 2) conditions.push(eq(profiles.handle, cleanHandle));

  const direct = await db
    .select({
      id: profiles.id,
      email: profiles.email,
      handle: profiles.handle,
      displayName: profiles.displayName,
      phoneNumber: profiles.phoneNumber,
      passcodeHash: profiles.passcodeHash,
      isSeededDemo: profiles.isSeededDemo,
    })
    .from(profiles)
    .where(and(eq(profiles.isSeededDemo, false), or(...conditions)))
    .limit(1);

  if (direct[0]) return direct[0];

  // Phone number fallback (compare normalized digits)
  if (digits.length >= 7 && !raw.includes('@') && !/[a-zA-Z]/.test(raw)) {
    const withPhones = await db
      .select({
        id: profiles.id,
        email: profiles.email,
        handle: profiles.handle,
        displayName: profiles.displayName,
        phoneNumber: profiles.phoneNumber,
        passcodeHash: profiles.passcodeHash,
        isSeededDemo: profiles.isSeededDemo,
      })
      .from(profiles)
      .where(and(eq(profiles.isSeededDemo, false), sql`${profiles.phoneNumber} IS NOT NULL`));
    const matched = withPhones.find((u) => normalizePhoneDigits(u.phoneNumber) === digits);
    if (matched) return matched;
  }

  return null;
}

export async function loginWithPasscodeServer(
  identifier: string,
  passcode: string,
): Promise<{ token: string; profile: ProfileDTO }> {
  const user = await findRealAccountByIdentifier(identifier);
  if (!user) {
    throw Object.assign(
      new Error('No account found for that @handle, email, or phone. Create a new account first.'),
      { status: 404 },
    );
  }
  if (!verifyPasscode(passcode, user.passcodeHash)) {
    throw Object.assign(new Error('Incorrect passcode. Try again or use a Login code.'), {
      status: 401,
    });
  }
  const token = await createSession(user.id);
  const profile = (await getFullProfileById(user.id, new Set([user.id])))!;
  return { token, profile };
}

// Server-side in-memory OTP login codes (single-use, 5-min expiry, max 5 attempts)
const pendingServerOtps = new Map<
  string,
  { userId: string; code: string; channel: 'email' | 'phone'; expiresAt: number; attempts: number }
>();

function detectCodeChannel(raw: string): 'email' | 'phone' | null {
  const trimmed = raw.trim();
  if (trimmed.includes('@') && trimmed.includes('.')) return 'email';
  const digits = normalizePhoneDigits(trimmed);
  if (digits.length >= 7 && !/[a-zA-Z]/.test(trimmed)) return 'phone';
  return null;
}

function maskEmail(email: string): string {
  const [name, domain] = email.split('@');
  if (!domain) return email;
  return `${name.slice(0, Math.min(2, name.length))}***@${domain}`;
}

function maskPhone(phone: string): string {
  const digits = normalizePhoneDigits(phone);
  return digits.length >= 4 ? `***-***-${digits.slice(-4)}` : phone;
}

export async function requestServerLoginCode(identifier: string): Promise<{
  channel: 'email' | 'phone';
  maskedTarget: string;
  demoCode: string;
}> {
  const channel = detectCodeChannel(identifier);
  if (!channel) {
    throw Object.assign(
      new Error('Login codes require an email address or phone number. Use Passcode for @handle.'),
      { status: 400 },
    );
  }
  const user = await findRealAccountByIdentifier(identifier);
  if (!user) {
    throw Object.assign(
      new Error(`No account found for that ${channel === 'email' ? 'email' : 'phone number'}.`),
      { status: 404 },
    );
  }
  const code = String(100000 + (crypto.randomInt(0, 900000)));
  pendingServerOtps.set(user.id, {
    userId: user.id,
    code,
    channel,
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
  });
  return {
    channel,
    maskedTarget: channel === 'email' ? maskEmail(user.email) : maskPhone(user.phoneNumber ?? identifier),
    demoCode: code,
  };
}

export async function verifyServerLoginCode(
  identifier: string,
  code: string,
): Promise<{ token: string; profile: ProfileDTO }> {
  const user = await findRealAccountByIdentifier(identifier);
  if (!user) {
    throw Object.assign(new Error('Account not found. Request a new code.'), { status: 404 });
  }
  const entry = pendingServerOtps.get(user.id);
  if (!entry) {
    throw Object.assign(new Error('Request a login code first.'), { status: 400 });
  }
  if (Date.now() > entry.expiresAt) {
    pendingServerOtps.delete(user.id);
    throw Object.assign(new Error('That code expired. Request a new one.'), { status: 400 });
  }
  entry.attempts += 1;
  if (entry.attempts > 5) {
    pendingServerOtps.delete(user.id);
    throw Object.assign(new Error('Too many incorrect attempts. Request a new code.'), { status: 429 });
  }
  const cleanCode = code.replace(/\s+/g, '');
  if (
    cleanCode.length !== entry.code.length ||
    !crypto.timingSafeEqual(Buffer.from(cleanCode), Buffer.from(entry.code))
  ) {
    throw Object.assign(new Error('Incorrect login code. Please check and try again.'), { status: 401 });
  }
  pendingServerOtps.delete(user.id);
  const token = await createSession(user.id);
  const profile = (await getFullProfileById(user.id, new Set([user.id])))!;
  return { token, profile };
}

/**
 * Live friend discovery across ALL real (non-demo) users in PostgreSQL.
 * Searches exact/partial @handle, display name, email, or phone number digits
 * without exposing another user's private email or raw phone number.
 */
export async function searchRealUsers(
  viewerUserId: string,
  rawQuery: string,
  onlineIds: Set<string>,
): Promise<PublicUserSearchDTO[]> {
  await ensureAuthSchema();
  const q = rawQuery.trim();
  const qLower = q.toLowerCase();
  const qHandle = qLower.replace(/^@+/, '');
  const qDigits = normalizePhoneDigits(q);
  const isSeedViewer = SEED_IDS.includes(viewerUserId);

  const rows = await db
    .select({
      id: profiles.id,
      email: profiles.email,
      handle: profiles.handle,
      displayName: profiles.displayName,
      phoneNumber: profiles.phoneNumber,
      accountType: profiles.accountType,
      bio: profiles.bio,
      gender: profiles.gender,
      website: profiles.website,
      avatarUrl: profiles.avatarUrl,
      avatarColor: profiles.avatarColor,
      isSeededDemo: profiles.isSeededDemo,
      status: userPresence.status,
    })
    .from(profiles)
    .leftJoin(userPresence, eq(userPresence.userId, profiles.id))
    .where(
      and(
        ne(profiles.id, viewerUserId),
        isSeedViewer ? sql`true` : eq(profiles.isSeededDemo, false),
        q
          ? or(
              ilike(profiles.handle, `%${qHandle}%`),
              ilike(profiles.displayName, `%${q}%`),
              ilike(profiles.email, `%${qLower}%`),
              qDigits.length >= 4 ? sql`regexp_replace(COALESCE(${profiles.phoneNumber}, ''), '[^0-9]', '', 'g') LIKE ${`%${qDigits}%`}` : sql`false`,
            )
          : sql`true`,
      ),
    )
    .limit(30);

  return rows.map((r) => {
    const h = r.handle || normalizeHandle(r.displayName) || 'member';
    let matchedBy: PublicUserSearchDTO['matchedBy'] = 'handle';
    if (q) {
      if (qDigits.length >= 4 && normalizePhoneDigits(r.phoneNumber).includes(qDigits)) {
        matchedBy = 'phone';
      } else if (r.email.toLowerCase() === qLower) {
        matchedBy = 'email';
      } else if (h.toLowerCase().includes(qHandle)) {
        matchedBy = 'handle';
      } else {
        matchedBy = 'name';
      }
    }
    return {
      id: r.id,
      handle: h,
      displayName: r.displayName,
      accountType: r.accountType === 'business' ? 'business' : 'personal',
      bio: r.bio ?? '',
      gender: r.gender ?? '',
      website: r.website ?? '',
      avatarUrl: r.avatarUrl,
      avatarColor: r.avatarColor,
      status: onlineIds.has(r.id) ? 'online' : (r.status ?? 'offline'),
      matchedBy,
    };
  });
}

export async function updateFullUserProfile(
  userId: string,
  patch: {
    displayName?: string;
    handle?: string;
    email?: string;
    phoneNumber?: string | null;
    bio?: string;
    gender?: string;
    accountType?: 'personal' | 'business';
    website?: string;
    avatarUrl?: string | null;
    roleTitle?: string;
    avatarColor?: string;
  },
): Promise<ProfileDTO | null> {
  await ensureAuthSchema();
  const updateData: Partial<typeof profiles.$inferInsert> = {};

  if (patch.displayName !== undefined) {
    const clean = patch.displayName.trim().slice(0, 60);
    if (clean) updateData.displayName = clean;
  }
  if (patch.handle !== undefined) {
    const cleanHandle = normalizeHandle(patch.handle);
    if (cleanHandle.length < 3) {
      throw Object.assign(new Error('Handle must be at least 3 letters or numbers.'), { status: 400 });
    }
    const taken = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(and(eq(profiles.handle, cleanHandle), ne(profiles.id, userId)))
      .limit(1);
    if (taken.length > 0) {
      throw Object.assign(new Error(`@${cleanHandle} is already taken.`), { status: 409 });
    }
    updateData.handle = cleanHandle;
  }
  if (patch.email !== undefined) {
    const cleanEmail = patch.email.trim().toLowerCase();
    if (!cleanEmail.includes('@')) {
      throw Object.assign(new Error('Enter a valid email address.'), { status: 400 });
    }
    const taken = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(and(eq(profiles.email, cleanEmail), ne(profiles.id, userId)))
      .limit(1);
    if (taken.length > 0) {
      throw Object.assign(new Error('That email address is already registered.'), { status: 409 });
    }
    updateData.email = cleanEmail;
  }
  if (patch.phoneNumber !== undefined) {
    const digits = normalizePhoneDigits(patch.phoneNumber);
    updateData.phoneNumber = patch.phoneNumber && digits.length >= 7 ? patch.phoneNumber.trim().slice(0, 24) : null;
  }
  if (patch.bio !== undefined) {
    updateData.bio = patch.bio.trim().slice(0, 140);
  }
  if (patch.gender !== undefined) {
    updateData.gender = patch.gender === 'male' || patch.gender === 'female' || patch.gender === 'other' ? patch.gender : '';
  }
  if (patch.accountType !== undefined) {
    updateData.accountType = patch.accountType;
  }
  if (patch.website !== undefined) {
    updateData.website = patch.website.trim().slice(0, 200);
  }
  if (patch.avatarUrl !== undefined) {
    updateData.avatarUrl = isValidAvatarDataOrUrl(patch.avatarUrl);
  }
  if (patch.roleTitle !== undefined) {
    updateData.roleTitle = patch.roleTitle.trim().slice(0, 80);
  }
  if (patch.avatarColor !== undefined && /^#[0-9a-fA-F]{6}$/.test(patch.avatarColor)) {
    updateData.avatarColor = patch.avatarColor;
  }

  if (Object.keys(updateData).length > 0) {
    await db.update(profiles).set(updateData).where(eq(profiles.id, userId));
  }
  return getFullProfileById(userId);
}

/**
 * Deletes a real user account permanently. Foreign-key cascades remove sessions,
 * folders, stickers, participation rows, presence, and sent messages.
 * Seeded demo accounts are protected from deletion.
 */
export async function deleteUserAccount(userId: string): Promise<void> {
  await ensureAuthSchema();
  if (SEED_IDS.includes(userId)) {
    throw Object.assign(new Error('Demo workspace accounts cannot be deleted.'), { status: 403 });
  }
  const existing = await db
    .select({ id: profiles.id, isSeededDemo: profiles.isSeededDemo })
    .from(profiles)
    .where(eq(profiles.id, userId))
    .limit(1);
  if (!existing[0]) {
    throw Object.assign(new Error('Account not found.'), { status: 404 });
  }
  if (existing[0].isSeededDemo) {
    throw Object.assign(new Error('Demo workspace accounts cannot be deleted.'), { status: 403 });
  }
  await db.delete(authSessions).where(eq(authSessions.userId, userId));
  await db.delete(profiles).where(eq(profiles.id, userId));
}

export async function findOrCreateOAuthUser(params: {
  provider: 'github';
  providerUserId: string;
  email?: string | null;
  displayName: string;
  preferredHandle?: string | null;
  avatarUrl?: string | null;
  accountType?: 'personal' | 'business';
}): Promise<{ token: string; profile: ProfileDTO }> {
  await ensureAuthSchema();
  const providerUid = `${params.provider}:${params.providerUserId}`;
  const cleanEmail = (params.email ?? '').trim().toLowerCase() || `${params.provider}.${params.providerUserId.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}@social.atline.local`;

  // 1) Existing linked social account
  const byProvider = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.firebaseUid, providerUid))
    .limit(1);

  if (byProvider[0]) {
    const token = await createSession(byProvider[0].id);
    const profile = (await getFullProfileById(byProvider[0].id, new Set([byProvider[0].id])))!;
    return { token, profile };
  }

  // 2) Existing real account with matching verified email (link smoothly)
  if (params.email && params.email.includes('@')) {
    const byEmail = await db
      .select({ id: profiles.id, isSeededDemo: profiles.isSeededDemo })
      .from(profiles)
      .where(eq(profiles.email, cleanEmail))
      .limit(1);
    if (byEmail[0] && !byEmail[0].isSeededDemo) {
      await db
        .update(profiles)
        .set({ firebaseUid: providerUid })
        .where(eq(profiles.id, byEmail[0].id));
      const token = await createSession(byEmail[0].id);
      const profile = (await getFullProfileById(byEmail[0].id, new Set([byEmail[0].id])))!;
      return { token, profile };
    }
  }

  // 3) Create a brand new real PostgreSQL account with unique canonical @handle
  const baseHandle =
    normalizeHandle(params.preferredHandle || params.displayName || cleanEmail.split('@')[0]) ||
    params.provider;
  let candidateHandle = baseHandle.length >= 3 ? baseHandle : `${baseHandle}.at`;
  for (let i = 0; i < 12; i++) {
    const taken = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(eq(profiles.handle, candidateHandle))
      .limit(1);
    if (taken.length === 0) break;
    candidateHandle = `${baseHandle.slice(0, 24)}.${crypto.randomInt(10, 9999)}`;
  }

  const userId = `user-${crypto.randomUUID().slice(0, 12)}`;
  const accountType = params.accountType === 'business' ? 'business' : 'personal';
  const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  const safeAvatar = isValidAvatarDataOrUrl(params.avatarUrl);
  const displayName = params.displayName.trim().slice(0, 60) || candidateHandle;

  await db.insert(profiles).values({
    id: userId,
    firebaseUid: providerUid,
    email: cleanEmail,
    handle: candidateHandle,
    displayName,
    roleTitle: accountType === 'business' ? `Business · @${candidateHandle}` : `@${candidateHandle}`,
    accountType,
    isSeededDemo: false,
    avatarUrl: safeAvatar,
    avatarColor: color,
    bio: '',
    defaultReadReceiptMode: 'ON',
  });

  await db.insert(userPresence).values({ userId, status: 'online', lastSeen: new Date() });

  for (const def of SEED_FOLDER_DEFS) {
    await db.insert(folders).values({
      id: `fld-${userId}-${def.key.toLowerCase()}`,
      userId,
      name: def.name,
      icon: def.icon,
      sortOrder: def.sortOrder,
      isCollapsed: false,
    });
  }

  const token = await createSession(userId);
  const profile = (await getFullProfileById(userId, new Set([userId])))!;
  return { token, profile };
}

// ============================================================================
// STICKERS CRUD (WhatsApp-style saved & custom stickers stored per user)
// ============================================================================

export async function listUserStickers(userId: string): Promise<StickerDTO[]> {
  await ensureAuthSchema();
  const rows = await db
    .select()
    .from(userStickers)
    .where(eq(userStickers.userId, userId))
    .orderBy(desc(userStickers.createdAt))
    .limit(120);
  return rows.map((r) => ({
    id: r.id,
    userId: r.userId,
    label: r.label,
    packId: r.packId,
    imageUrl: r.imageUrl,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function saveUserSticker(
  userId: string,
  params: { label: string; packId?: string; imageUrl: string },
): Promise<StickerDTO> {
  await ensureAuthSchema();
  const safeUrl = isValidAvatarDataOrUrl(params.imageUrl);
  if (!safeUrl) {
    throw Object.assign(new Error('Invalid sticker image format or size.'), { status: 400 });
  }
  const cleanLabel = (params.label || 'Sticker').trim().slice(0, 40) || 'Sticker';
  const cleanPack = (params.packId || 'custom').trim().slice(0, 32) || 'custom';

  // Deduplicate exact same sticker image for this user
  const existing = await db
    .select()
    .from(userStickers)
    .where(and(eq(userStickers.userId, userId), eq(userStickers.imageUrl, safeUrl)))
    .limit(1);
  if (existing[0]) {
    return {
      id: existing[0].id,
      userId: existing[0].userId,
      label: existing[0].label,
      packId: existing[0].packId,
      imageUrl: existing[0].imageUrl,
      createdAt: existing[0].createdAt.toISOString(),
    };
  }

  const id = `stk-${crypto.randomUUID().slice(0, 12)}`;
  const [inserted] = await db
    .insert(userStickers)
    .values({
      id,
      userId,
      label: cleanLabel,
      packId: cleanPack,
      imageUrl: safeUrl,
    })
    .returning();

  return {
    id: inserted.id,
    userId: inserted.userId,
    label: inserted.label,
    packId: inserted.packId,
    imageUrl: inserted.imageUrl,
    createdAt: inserted.createdAt.toISOString(),
  };
}

export async function deleteUserSticker(userId: string, stickerId: string): Promise<boolean> {
  await ensureAuthSchema();
  const deleted = await db
    .delete(userStickers)
    .where(and(eq(userStickers.id, stickerId), eq(userStickers.userId, userId)))
    .returning({ id: userStickers.id });
  return deleted.length > 0;
}

/**
 * Checks whether a canonical @handle is available in PostgreSQL and, if taken
 * or too short, returns up to 4 verified-available Instagram-style suggestions.
 */
export async function checkHandleAvailability(
  rawHandle: string,
  excludeUserId?: string | null,
): Promise<{
  normalized: string;
  available: boolean;
  reason?: string;
  suggestions: string[];
}> {
  await ensureAuthSchema();
  const normalized = normalizeHandle(rawHandle);
  if (normalized.length < 3) {
    return {
      normalized,
      available: false,
      reason: 'Use at least 3 letters, numbers, dots, or underscores.',
      suggestions: [],
    };
  }

  const takenRows = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(
      excludeUserId
        ? and(eq(profiles.handle, normalized), ne(profiles.id, excludeUserId))
        : eq(profiles.handle, normalized),
    )
    .limit(1);

  if (takenRows.length === 0) {
    return { normalized, available: true, suggestions: [] };
  }

  // Generate candidate alternatives and verify none exist in DB
  const base = normalized.slice(0, 22).replace(/[._]+$/, '');
  const candidates = [
    `${base}.real`,
    `${base}.app`,
    `${base}_${crypto.randomInt(10, 99)}`,
    `its.${base}`,
    `${base}.${new Date().getFullYear().toString().slice(-2)}`,
    `hey.${base}`,
    `${base}_${crypto.randomInt(100, 999)}`,
  ]
    .map((c) => normalizeHandle(c))
    .filter((c, i, arr) => c.length >= 3 && c !== normalized && arr.indexOf(c) === i);

  const suggestions: string[] = [];
  for (const cand of candidates) {
    if (suggestions.length >= 4) break;
    const hit = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(eq(profiles.handle, cand))
      .limit(1);
    if (hit.length === 0) suggestions.push(cand);
  }

  return {
    normalized,
    available: false,
    reason: `@${normalized} is already taken.`,
    suggestions,
  };
}

/**
 * Returns a privacy-safe Instagram-style public profile view.
 * NEVER leaks private email, raw phone number, exact signup timestamp,
 * password hashes, or other users' private metadata.
 */
export async function getPublicProfileById(
  targetUserId: string,
  onlineIds: Set<string>,
  viewerUserId?: string | null,
): Promise<PublicProfileFullDTO | null> {
  await ensureAuthSchema();
  const [r] = await db
    .select({
      id: profiles.id,
      handle: profiles.handle,
      displayName: profiles.displayName,
      roleTitle: profiles.roleTitle,
      accountType: profiles.accountType,
      bio: profiles.bio,
      gender: profiles.gender,
      website: profiles.website,
      avatarUrl: profiles.avatarUrl,
      avatarColor: profiles.avatarColor,
      createdAt: profiles.createdAt,
      defaultReadReceiptMode: profiles.defaultReadReceiptMode,
      status: userPresence.status,
      lastSeen: userPresence.lastSeen,
    })
    .from(profiles)
    .leftJoin(userPresence, eq(userPresence.userId, profiles.id))
    .where(eq(profiles.id, targetUserId))
    .limit(1);
  if (!r) return null;

  const h = r.handle || normalizeHandle(r.displayName) || 'member';
  const joinedLabel = r.createdAt
    ? r.createdAt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : 'Recently';

  // Aggregate follow counts
  const [followersAgg] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(userFollows)
    .where(eq(userFollows.followingId, targetUserId));
  const [followingAgg] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(userFollows)
    .where(eq(userFollows.followerId, targetUserId));

  let isFollowing = false;
  let followsYou = false;
  let mutualsCount = 0;
  let mutuals: MutualUserPreviewDTO[] = [];

  if (viewerUserId && viewerUserId !== targetUserId) {
    const [relOut] = await db
      .select({ id: userFollows.id })
      .from(userFollows)
      .where(and(eq(userFollows.followerId, viewerUserId), eq(userFollows.followingId, targetUserId)))
      .limit(1);
    isFollowing = Boolean(relOut);

    const [relIn] = await db
      .select({ id: userFollows.id })
      .from(userFollows)
      .where(and(eq(userFollows.followerId, targetUserId), eq(userFollows.followingId, viewerUserId)))
      .limit(1);
    followsYou = Boolean(relIn);

    // Mutuals: users the viewer follows who also follow the target
    const mutualResult = await db.execute<{
      id: string;
      handle: string | null;
      display_name: string;
      avatar_url: string | null;
      avatar_color: string;
      account_type: string;
    }>(sql`
      SELECT p.id, p.handle, p.display_name, p.avatar_url, p.avatar_color, p.account_type
      FROM user_follows f1
      INNER JOIN user_follows f2 ON f1.following_id = f2.follower_id
      INNER JOIN profiles p ON p.id = f1.following_id
      WHERE f1.follower_id = ${viewerUserId}
        AND f2.following_id = ${targetUserId}
        AND p.id <> ${viewerUserId}
        AND p.id <> ${targetUserId}
      ORDER BY p.display_name ASC
      LIMIT 12
    `);
    const rowsList = mutualResult.rows ?? [];
    mutualsCount = rowsList.length;
    mutuals = rowsList.slice(0, 6).map((m) => ({
      id: m.id,
      handle: m.handle || normalizeHandle(m.display_name) || 'member',
      displayName: m.display_name,
      avatarUrl: m.avatar_url,
      avatarColor: m.avatar_color,
      accountType: m.account_type === 'business' ? 'business' : 'personal',
    }));
  }

  // Respect user's global privacy setting when deciding whether to expose live status/lastSeen
  const revealActivity =
    viewerUserId === targetUserId || r.defaultReadReceiptMode === 'ON';

  return {
    id: r.id,
    handle: h,
    displayName: r.displayName,
    roleTitle: r.roleTitle,
    accountType: r.accountType === 'business' ? 'business' : 'personal',
    bio: r.bio ?? '',
    gender: r.gender ?? '',
    website: r.website ?? '',
    avatarUrl: r.avatarUrl,
    avatarColor: r.avatarColor,
    status: revealActivity
      ? onlineIds.has(r.id)
        ? 'online'
        : (r.status ?? 'offline')
      : 'offline',
    lastSeen: revealActivity && r.lastSeen ? r.lastSeen.toISOString() : null,
    joinedLabel,
    followersCount: Number(followersAgg?.count ?? 0),
    followingCount: Number(followingAgg?.count ?? 0),
    mutualsCount,
    isFollowing,
    followsYou,
    mutuals,
  };
}

export async function followUser(followerId: string, followingId: string): Promise<void> {
  await ensureAuthSchema();
  if (followerId === followingId) return;
  await db
    .insert(userFollows)
    .values({ followerId, followingId })
    .onConflictDoNothing();
}

export async function unfollowUser(followerId: string, followingId: string): Promise<void> {
  await ensureAuthSchema();
  await db
    .delete(userFollows)
    .where(and(eq(userFollows.followerId, followerId), eq(userFollows.followingId, followingId)));
}



