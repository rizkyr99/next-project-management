import { beforeEach, describe, expect, it, vi } from 'vitest';

const getSession = vi.hoisted(() => vi.fn());
vi.mock('@/db/drizzle', () => ({ db: {} }));
vi.mock('@/lib/auth-session', () => ({ getSession }));
vi.mock('@/lib/auth', () => ({ auth: { api: { getSession } } }));

import { isAdminUser, parseAdminEmails, requireAdminAction, requireAdminPage } from '@/lib/admin';
import { AuthzError, UnauthenticatedError } from '@/lib/authz';
import { notFound, redirect } from 'next/navigation';

beforeEach(() => {
  vi.resetAllMocks();
  delete process.env.ADMIN_EMAILS;
});

describe('parseAdminEmails & isAdminUser', () => {
  it('parses comma and whitespace separated allowlists case-insensitively', () => {
    expect([...parseAdminEmails('Alice@Example.com, bob@example.com  \n carol@example.com')]).toEqual([
      'alice@example.com',
      'bob@example.com',
      'carol@example.com',
    ]);
    expect(parseAdminEmails('')).toEqual(new Set());
    expect(parseAdminEmails(undefined)).toEqual(new Set());
  });

  it('fails closed when ADMIN_EMAILS is unset or the email is unverified', () => {
    expect(isAdminUser({ email: 'alice@example.com', emailVerified: true }, undefined)).toBe(false);
    expect(isAdminUser({ email: 'alice@example.com', emailVerified: false }, 'alice@example.com')).toBe(false);
    expect(isAdminUser({ email: 'bob@example.com', emailVerified: true }, 'alice@example.com')).toBe(false);
    expect(isAdminUser({ email: 'ALICE@example.com', emailVerified: true }, 'alice@example.com')).toBe(true);
  });
});

describe('requireAdminAction', () => {
  it('throws UnauthenticatedError without a session', async () => {
    getSession.mockResolvedValue(null);
    await expect(requireAdminAction()).rejects.toBeInstanceOf(UnauthenticatedError);
  });

  it('throws AuthzError for non-admins or unverified admins', async () => {
    process.env.ADMIN_EMAILS = 'admin@tide.test';
    getSession.mockResolvedValueOnce({ user: { id: 'u1', email: 'user@tide.test', emailVerified: true } });
    await expect(requireAdminAction()).rejects.toBeInstanceOf(AuthzError);

    getSession.mockResolvedValueOnce({ user: { id: 'u2', email: 'admin@tide.test', emailVerified: false } });
    await expect(requireAdminAction()).rejects.toBeInstanceOf(AuthzError);
  });

  it('returns the session for a verified admin', async () => {
    process.env.ADMIN_EMAILS = 'admin@tide.test';
    const session = { user: { id: 'u1', email: 'admin@tide.test', emailVerified: true } };
    getSession.mockResolvedValueOnce(session);
    expect(await requireAdminAction()).toEqual(session);
  });
});

describe('requireAdminPage', () => {
  it('redirects logged-out users to login and 404s non-admins', async () => {
    process.env.ADMIN_EMAILS = 'admin@tide.test';
    vi.mocked(redirect).mockImplementation(() => {
      throw new Error('NEXT_REDIRECT');
    });
    vi.mocked(notFound).mockImplementation(() => {
      throw new Error('NEXT_NOT_FOUND');
    });

    getSession.mockResolvedValueOnce(null);
    await expect(requireAdminPage()).rejects.toThrow('NEXT_REDIRECT');
    expect(redirect).toHaveBeenCalledWith('/login?callbackURL=/admin');

    getSession.mockResolvedValueOnce({ user: { id: 'u1', email: 'outsider@tide.test', emailVerified: true } });
    await expect(requireAdminPage()).rejects.toThrow('NEXT_NOT_FOUND');
    expect(notFound).toHaveBeenCalled();
  });
});
