import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chain } from '../../helpers/db-mock';

const db = vi.hoisted(() => ({
  select: vi.fn(),
  update: vi.fn(),
  insert: vi.fn(),
  delete: vi.fn(),
  batch: vi.fn(),
}));
const getSession = vi.hoisted(() => vi.fn());

vi.mock('@/db/drizzle', () => ({ db }));
vi.mock('@/lib/auth', () => ({ auth: { api: { getSession } } }));
vi.mock('@/lib/auth-session', () => ({ getSession }));

import {
  clearWorkspacePlanOverride,
  endWorkspaceTrial,
  extendWorkspaceTrial,
  revokeUserSessions,
  setWorkspacePlanOverride,
  verifyUserEmail,
} from '@/features/admin/actions';
import { revalidatePath } from 'next/cache';

const adminSession = { user: { id: 'admin-1', email: 'ops@tide.test', emailVerified: true } };

beforeEach(() => {
  vi.resetAllMocks();
  process.env.ADMIN_EMAILS = 'ops@tide.test';
  getSession.mockResolvedValue(adminSession);
  db.update.mockReturnValue(chain(undefined));
  db.insert.mockReturnValue(chain(undefined));
  db.delete.mockReturnValue(chain(undefined));
  db.batch.mockResolvedValue([]);
});

describe('admin actions authorization', () => {
  it('blocks non-admin callers with Not found.', async () => {
    getSession.mockResolvedValue({ user: { id: 'u-1', email: 'member@tide.test', emailVerified: true } });
    expect(
      await setWorkspacePlanOverride({ workspaceId: 'ws-1', plan: 'studio', note: 'Internal' }),
    ).toEqual({ error: 'Not found.' });
    expect(db.batch).not.toHaveBeenCalled();
  });

  it('blocks logged-out callers with session expired', async () => {
    getSession.mockResolvedValue(null);
    expect(await extendWorkspaceTrial({ workspaceId: 'ws-1', days: 14 })).toEqual({
      error: 'Your session has expired. Log in again to continue.',
    });
    expect(db.batch).not.toHaveBeenCalled();
  });
});

describe('setWorkspacePlanOverride & clearWorkspacePlanOverride', () => {
  it('grants a permanent Studio override and records an audit entry', async () => {
    db.select.mockReturnValueOnce(
      chain([{ id: 'ws-1', slug: 'internal', name: 'Internal', planOverride: null, planOverrideEndsAt: null }]),
    );
    const res = await setWorkspacePlanOverride({
      workspaceId: 'ws-1',
      plan: 'studio',
      expiresAt: null,
      note: 'Internal team workspace',
    });
    expect(res).toEqual({ success: true });
    expect(db.batch).toHaveBeenCalledTimes(1);
    expect(revalidatePath).toHaveBeenCalledWith('/admin', 'layout');
    expect(revalidatePath).toHaveBeenCalledWith('/workspaces/internal', 'layout');
  });

  it('rejects a past expiry date', async () => {
    const res = await setWorkspacePlanOverride({
      workspaceId: 'ws-1',
      plan: 'pro',
      expiresAt: '2020-01-01',
    });
    expect(res).toEqual({ error: 'Expiry date must be in the future.' });
    expect(db.batch).not.toHaveBeenCalled();
  });

  it('clears an existing override and rejects when none is set', async () => {
    db.select.mockReturnValueOnce(
      chain([{ id: 'ws-1', slug: 'internal', name: 'Internal', planOverride: null, planOverrideEndsAt: null }]),
    );
    expect(await clearWorkspacePlanOverride({ workspaceId: 'ws-1' })).toEqual({
      error: 'This workspace has no plan override.',
    });

    db.select.mockReturnValueOnce(
      chain([{ id: 'ws-1', slug: 'internal', name: 'Internal', planOverride: 'studio', planOverrideEndsAt: null }]),
    );
    expect(await clearWorkspacePlanOverride({ workspaceId: 'ws-1', reason: 'Switched to Polar' })).toEqual({
      success: true,
    });
    expect(db.batch).toHaveBeenCalledTimes(1);
  });
});

describe('extendWorkspaceTrial & endWorkspaceTrial', () => {
  it('extends from an active trial end date rather than truncating it', async () => {
    const existingEnd = new Date(Date.now() + 5 * 86_400_000);
    db.select.mockReturnValueOnce(
      chain([{ id: 'ws-1', slug: 'acme', name: 'Acme', trialEndsAt: existingEnd }]),
    );

    const res = await extendWorkspaceTrial({ workspaceId: 'ws-1', days: 14, reason: 'Needs more eval time' });
    expect(res.error).toBeUndefined();
    expect(new Date(res.trialEndsAt!).getTime()).toBe(existingEnd.getTime() + 14 * 86_400_000);
    expect(db.batch).toHaveBeenCalledTimes(1);
  });

  it('refuses to end an already-ended trial, and ends an active one', async () => {
    db.select.mockReturnValueOnce(
      chain([{ id: 'ws-1', slug: 'acme', name: 'Acme', trialEndsAt: new Date(Date.now() - 86_400_000) }]),
    );
    expect(await endWorkspaceTrial({ workspaceId: 'ws-1' })).toEqual({
      error: 'This workspace is not on an active trial.',
    });

    db.select.mockReturnValueOnce(
      chain([{ id: 'ws-1', slug: 'acme', name: 'Acme', trialEndsAt: new Date(Date.now() + 86_400_000) }]),
    );
    expect(await endWorkspaceTrial({ workspaceId: 'ws-1', reason: 'Abuse' })).toEqual({ success: true });
    expect(db.batch).toHaveBeenCalledTimes(1);
  });
});

describe('user support actions', () => {
  it('marks an unverified user verified and rejects already-verified users', async () => {
    db.select.mockReturnValueOnce(
      chain([{ id: 'u-2', email: 'bob@acme.test', name: 'Bob', emailVerified: true }]),
    );
    expect(await verifyUserEmail({ userId: 'u-2' })).toEqual({
      error: 'This user’s email is already verified.',
    });

    db.select.mockReturnValueOnce(
      chain([{ id: 'u-2', email: 'bob@acme.test', name: 'Bob', emailVerified: false }]),
    );
    expect(await verifyUserEmail({ userId: 'u-2', reason: 'Support ticket #42' })).toEqual({ success: true });
    expect(db.batch).toHaveBeenCalledTimes(1);
  });

  it('prevents an admin from revoking their own sessions and revokes other users', async () => {
    expect(await revokeUserSessions({ userId: 'admin-1' })).toEqual({
      error: 'You cannot revoke your own active sessions from here.',
    });
    expect(db.batch).not.toHaveBeenCalled();

    db.select.mockReturnValueOnce(chain([{ id: 'u-2', email: 'bob@acme.test', name: 'Bob' }]));
    expect(await revokeUserSessions({ userId: 'u-2', reason: 'Compromised password' })).toEqual({ success: true });
    expect(db.batch).toHaveBeenCalledTimes(1);
  });
});
