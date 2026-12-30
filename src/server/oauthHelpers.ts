import crypto from 'node:crypto';
import type { OAuthProviderId } from '../shared/types.ts';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;

interface PendingStateEntry {
  provider: OAuthProviderId;
  nonceHash: string;
  codeVerifier: string;
  accountType: 'personal' | 'business';
  returnOrigin: string;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __atlineOAuthPendingStates?: Map<string, PendingStateEntry>;
};

const pendingStates = (globalStore.__atlineOAuthPendingStates ??= new Map());

export const OAUTH_STATE_COOKIE_NAME = 'atline_oauth_state_nonce';

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  try {
    return new URL(getAppUrl()).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export function isAllowedOAuthOrigin(originHeader: string | undefined, extraAllowed: string[] = []): boolean {
  if (!originHeader) return false;
  if (originHeader === getExpectedOrigin()) return true;
  return extraAllowed.includes(originHeader);
}

export function getOAuthRedirectUri(provider: OAuthProviderId): string {
  return `${getAppUrl()}/auth/callback/${provider}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function sha256Base64Url(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('base64url');
}

export interface ProviderConfig {
  id: OAuthProviderId;
  label: string;
  businessTag?: boolean;
  clientIdEnv: string;
  clientSecretEnv: string;
  authorizeUrl: string;
  tokenUrl: string;
  scope: string;
}

export const OAUTH_PROVIDERS: Record<OAuthProviderId, ProviderConfig> = {
  github: {
    id: 'github',
    label: 'GitHub',
    clientIdEnv: 'GITHUB_CLIENT_ID',
    clientSecretEnv: 'GITHUB_CLIENT_SECRET',
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    scope: 'read:user user:email',
  },
};

export function isValidOAuthProvider(value: string): value is OAuthProviderId {
  return value === 'github';
}

export function getProviderCredentials(provider: OAuthProviderId): {
  clientId: string;
  clientSecret: string;
  configured: boolean;
} {
  const cfg = OAUTH_PROVIDERS[provider];
  const clientId = (process.env[cfg.clientIdEnv] ?? '').trim();
  const clientSecret = (process.env[cfg.clientSecretEnv] ?? '').trim();
  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

export function createOAuthState(
  provider: OAuthProviderId,
  accountType: 'personal' | 'business',
  returnOrigin?: string,
): { state: string; nonce: string; codeChallenge: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const safeReturnOrigin = returnOrigin && /^https?:\/\/[^/\s]+$/i.test(returnOrigin)
    ? returnOrigin
    : getExpectedOrigin();
  pendingStates.set(state, {
    provider,
    nonceHash: sha256Hex(nonce),
    codeVerifier,
    accountType,
    returnOrigin: safeReturnOrigin,
    expiresAt: now + STATE_TTL_MS,
  });
  return {
    state,
    nonce,
    codeChallenge: sha256Base64Url(codeVerifier),
  };
}

export function consumeOAuthState(
  expectedProvider: OAuthProviderId,
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): PendingStateEntry | null {
  if (!incomingState || !cookieNonce) return null;
  const entry = pendingStates.get(incomingState);
  if (!entry) return null;
  pendingStates.delete(incomingState); // single-use
  if (entry.expiresAt <= Date.now()) return null;
  if (entry.provider !== expectedProvider) return null;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (
    expectedBuf.length !== actualBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, actualBuf)
  ) {
    return null;
  }
  return entry;
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string,
  targetOrigin?: string,
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const safeTargetOrigin = targetOrigin && /^https?:\/\/[^/\s]+$/i.test(targetOrigin)
    ? targetOrigin
    : getExpectedOrigin();
  const safeTargetOriginJson = JSON.stringify(safeTargetOrigin).replace(/</g, '\\u003c');
  const safeFallbackUrlJson = JSON.stringify(`${safeTargetOrigin}/`).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Authentication successful. This window will close automatically.'
    : errorMessage || 'Authentication failed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Atline Sign-In</title></head>
  <body style="font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8f8f8;color:#111;">
    <div style="text-align:center;padding:24px;max-width:360px;">
      <p style="font-size:14px;line-height:1.5;">${statusText.replace(/[<>]/g, '')}</p>
    </div>
    <script>
      (function () {
        var msg = ${safeJson};
        var targetOrigin = ${safeTargetOriginJson};
        var fallbackUrl = ${safeFallbackUrlJson};
        if (window.opener) {
          window.opener.postMessage(msg, targetOrigin);
          window.close();
        } else {
          window.location.href = fallbackUrl;
        }
      })();
    </script>
  </body>
</html>`;
}
