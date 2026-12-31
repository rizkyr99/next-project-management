import { z } from 'zod';

/** The "Allow this app?" page (app/(auth)/connect-app). */
export const CONSENT_PAGE = '/connect-app';

/**
 * What Better Auth's mcp() plugin stores (as JSON, in `verification.value`)
 * between /mcp/authorize and /mcp/token.
 */
const storedRequestSchema = z.object({
  clientId: z.string(),
  redirectURI: z.string(),
  scope: z.array(z.string()),
  userId: z.string(),
  requireConsent: z.boolean(),
  state: z.string().nullish(),
  codeChallenge: z.string().nullish(),
  codeChallengeMethod: z.string().nullish(),
  nonce: z.string().nullish(),
});

export type StoredAuthRequest = z.infer<typeof storedRequestSchema>;

export function parseStoredAuthRequest(value: string): StoredAuthRequest | null {
  try {
    return storedRequestSchema.safeParse(JSON.parse(value)).data ?? null;
  } catch {
    return null;
  }
}

/**
 * True for a stored code nobody has allowed yet. Better Auth's token endpoint
 * doesn't look at this itself, so lib/auth.ts asks before every exchange.
 */
export function isAwaitingConsent(value: string): boolean {
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === 'object' && parsed !== null && 'requireConsent' in parsed && parsed.requireConsent === true;
  } catch {
    return false;
  }
}

// Anyone can register an app with any return address, and the page sends the
// browser there: these would run as a script on our own page, or show content
// that looks like ours.
const UNSAFE_PROTOCOLS = new Set(['javascript:', 'data:', 'vbscript:', 'blob:', 'file:', 'about:', 'view-source:']);

/** The app's return address, or null when it isn't safe to open. */
export function parseReturnUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    if (UNSAFE_PROTOCOLS.has(url.protocol)) return null;
    // "https://claude.ai@evil.example" reads like claude.ai.
    if (url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

export type ReturnDestination = { kind: 'website' | 'device' | 'app'; label: string };

/** Where the person goes after answering, in words they can check. */
export function describeReturnUrl(url: URL): ReturnDestination {
  if (url.protocol === 'http:' || url.protocol === 'https:') {
    const host = url.hostname;
    const loopback =
      host === 'localhost' || host.endsWith('.localhost') || host === '[::1]' || /^127(\.\d{1,3}){3}$/.test(host);
    return loopback ? { kind: 'device', label: url.host } : { kind: 'website', label: url.host };
  }
  return { kind: 'app', label: `${url.protocol}//` };
}

const MAX_NAME = 60;

/** An app picks its own name: keep it to one short, plain line. */
export function displayAppName(name: string | null | undefined): string {
  const clean = (name ?? '')
    // Control and invisible formatting characters, such as ones that flip the
    // reading direction.
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'An unnamed app';
  const chars = [...clean];
  return chars.length > MAX_NAME ? `${chars.slice(0, MAX_NAME - 1).join('')}…` : clean;
}

/** The address that finishes the request: with a code when allowed, an error when not. */
export function buildReturnUrl(
  request: Pick<StoredAuthRequest, 'redirectURI' | 'state'>,
  result: { code: string } | { error: string; description: string },
): string | null {
  const url = parseReturnUrl(request.redirectURI);
  if (!url) return null;
  if ('code' in result) {
    url.searchParams.set('code', result.code);
  } else {
    url.searchParams.set('error', result.error);
    url.searchParams.set('error_description', result.description);
  }
  // The app matches the answer to its question with this, also for a refusal.
  if (request.state) url.searchParams.set('state', request.state);
  return url.toString();
}

/** The same request from the start, for continuing as someone else. */
export function restartPath(request: StoredAuthRequest): string {
  const params = new URLSearchParams({
    client_id: request.clientId,
    response_type: 'code',
    redirect_uri: request.redirectURI,
    scope: request.scope.join(' '),
  });
  if (request.state) params.set('state', request.state);
  if (request.codeChallenge) params.set('code_challenge', request.codeChallenge);
  if (request.codeChallengeMethod) params.set('code_challenge_method', request.codeChallengeMethod);
  if (request.nonce) params.set('nonce', request.nonce);
  return `/api/auth/mcp/authorize?${params.toString()}`;
}
