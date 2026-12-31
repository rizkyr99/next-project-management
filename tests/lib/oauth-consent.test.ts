import { describe, expect, it } from 'vitest';
import {
  buildReturnUrl,
  describeReturnUrl,
  displayAppName,
  isAwaitingConsent,
  parseReturnUrl,
  parseStoredAuthRequest,
  restartPath,
} from '@/lib/oauth-consent';

const stored = {
  clientId: 'client1',
  redirectURI: 'https://claude.ai/api/callback?x=1',
  scope: ['openid', 'offline_access'],
  userId: 'u1',
  authTime: 1,
  requireConsent: true,
  state: 'st&te',
  codeChallenge: 'abc',
  codeChallengeMethod: 'S256',
};

describe('parseReturnUrl', () => {
  it.each(['https://claude.ai/cb', 'http://localhost:1234/cb', 'cursor://anysphere.cursor/cb', 'com.example.app:/cb'])(
    'accepts %s',
    (url) => expect(parseReturnUrl(url)).not.toBeNull(),
  );

  it.each([
    'javascript:alert(1)',
    ' JaVaScRiPt:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,<script>1</script>',
    'vbscript:x',
    'blob:https://tide.example/1',
    'file:///etc/passwd',
    'https://claude.ai@evil.example/cb',
    '/relative',
    '',
  ])('refuses %j', (url) => expect(parseReturnUrl(url)).toBeNull());
});

describe('describeReturnUrl', () => {
  it.each([
    ['https://claude.ai/cb', 'website', 'claude.ai'],
    ['https://localhost.evil.example/cb', 'website', 'localhost.evil.example'],
    ['https://127.0.0.1.evil.example/cb', 'website', '127.0.0.1.evil.example'],
    ['http://localhost:1234/cb', 'device', 'localhost:1234'],
    ['http://127.0.0.1:99/cb', 'device', '127.0.0.1:99'],
    ['http://[::1]:99/cb', 'device', '[::1]:99'],
    ['cursor://anysphere/cb', 'app', 'cursor://'],
  ])('%s is a %s: %s', (url, kind, label) => expect(describeReturnUrl(new URL(url))).toEqual({ kind, label }));
});

describe('displayAppName', () => {
  it('keeps a normal name', () => expect(displayAppName(' Claude  Code ')).toBe('Claude Code'));
  it('names an app without one', () => {
    expect(displayAppName(null)).toBe('An unnamed app');
    expect(displayAppName('\u200b\u202e')).toBe('An unnamed app');
  });
  it('removes line breaks and direction marks', () => expect(displayAppName('Cla\u202eude\nTide')).toBe('Cla ude Tide'));
  it('shortens a long name', () => expect([...displayAppName('😀'.repeat(200))]).toHaveLength(60));
});

describe('stored requests', () => {
  it('knows which are waiting for an answer', () => {
    expect(isAwaitingConsent(JSON.stringify(stored))).toBe(true);
    expect(isAwaitingConsent(JSON.stringify({ ...stored, requireConsent: false }))).toBe(false);
    expect(isAwaitingConsent('some-user-id')).toBe(false);
    expect(isAwaitingConsent('null')).toBe(false);
  });
  it('reads only values with the right shape', () => {
    expect(parseStoredAuthRequest(JSON.stringify(stored))?.clientId).toBe('client1');
    expect(parseStoredAuthRequest('some-user-id')).toBeNull();
    expect(parseStoredAuthRequest('{"userId":"u1"}')).toBeNull();
  });
});

describe('buildReturnUrl', () => {
  it('adds the code and the state, keeping the app’s own query', () => {
    expect(buildReturnUrl(stored, { code: 'c1' })).toBe('https://claude.ai/api/callback?x=1&code=c1&state=st%26te');
  });
  it('tells the app when it was refused, with the state', () => {
    const url = new URL(buildReturnUrl(stored, { error: 'access_denied', description: 'No' })!);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      x: '1',
      error: 'access_denied',
      error_description: 'No',
      state: 'st&te',
    });
  });
  it('never returns an unsafe address', () => {
    expect(buildReturnUrl({ redirectURI: 'javascript:alert(1)', state: null }, { code: 'c1' })).toBeNull();
  });
});

it('restartPath repeats the whole request', () => {
  const url = new URL(restartPath(parseStoredAuthRequest(JSON.stringify(stored))!), 'http://x');
  expect(url.pathname).toBe('/api/auth/mcp/authorize');
  expect(Object.fromEntries(url.searchParams)).toEqual({
    client_id: 'client1',
    response_type: 'code',
    redirect_uri: 'https://claude.ai/api/callback?x=1',
    scope: 'openid offline_access',
    state: 'st&te',
    code_challenge: 'abc',
    code_challenge_method: 'S256',
  });
});
