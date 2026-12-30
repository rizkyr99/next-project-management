import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockInsert, mockSelect, mockBatch } = vi.hoisted(() => ({
  mockInsert: vi.fn(),
  mockSelect: vi.fn(),
  mockBatch: vi.fn(),
}));

vi.mock('@/db/drizzle', () => ({
  db: { insert: mockInsert, select: mockSelect, batch: mockBatch },
}));

vi.mock('@/lib/auth', () => ({
  auth: { api: { getSession: vi.fn() } },
}));

vi.mock('@/lib/activity', () => ({
  insertActivity: vi.fn(),
}));

vi.mock('@/lib/subscription', () => ({
  cancelWorkspaceSubscription: vi.fn(),
  trialEndForNewWorkspace: vi.fn(async () => null),
}));

vi.mock('next/headers', () => ({
  headers: vi.fn(() => new Headers()),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  unstable_rethrow: vi.fn(),
}));

import { createWorkspace } from '@/features/workspaces/actions';
import { auth } from '@/lib/auth';

const mockSession = { user: { id: 'user-1', name: 'Test', email: 'test@example.com' } };

beforeEach(() => vi.resetAllMocks());

describe('createWorkspace', () => {
  it('returns a session-expired message when there is no session', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null);
    expect(await createWorkspace({ name: 'My WS', url: 'my-ws' })).toEqual({ error: 'Your session has expired. Log in again to continue.' });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  // E1: every workspace has its own plan, so there's no limit on how many.
  function allowCreate() {
    vi.mocked(auth.api.getSession).mockResolvedValue(mockSession as never);
  }

  it('writes the workspace, owner membership and Getting started project in one batch', async () => {
    allowCreate();
    const inserted: Record<string, unknown>[] = [];
    mockInsert.mockImplementation(() => ({
      values: (v: Record<string, unknown>) => {
        inserted.push(v);
        return { kind: 'insert' };
      },
    }));
    mockBatch.mockResolvedValue([]);

    const result = await createWorkspace({ name: 'My WS', url: 'my-ws' });

    expect(result).toEqual({ slug: 'my-ws' });
    expect(mockBatch).toHaveBeenCalledOnce();
    // workspace, owner, then the Getting started project, its columns and tasks
    expect(mockBatch.mock.calls[0][0]).toHaveLength(5);
    const [ws, owner, gettingStarted, columns, tasks] = inserted as unknown as [
      Record<string, unknown>,
      Record<string, unknown>,
      Record<string, unknown>,
      { id: string; isDefault?: boolean }[],
      { title: string; statusId: string; projectId: string }[],
    ];
    expect(owner).toMatchObject({ workspaceId: ws.id, userId: 'user-1', role: 'owner' });
    expect(gettingStarted).toMatchObject({ name: 'Getting started', workspaceId: ws.id });
    expect(columns).toHaveLength(3);
    expect(tasks.length).toBeGreaterThanOrEqual(5);
    // Every task belongs to the project and one of its columns.
    const columnIds = new Set(columns.map((c) => c.id));
    expect(tasks.every((t) => t.projectId === gettingStarted.id && columnIds.has(t.statusId))).toBe(true);
  });

  it('reports a taken URL when the slug violates the unique constraint', async () => {
    allowCreate();
    mockInsert.mockImplementation(() => ({ values: () => ({}) }));
    mockBatch.mockRejectedValue(
      Object.assign(new Error('Failed query'), { cause: { code: '23505' } }),
    );

    const result = await createWorkspace({ name: 'My WS', url: 'taken' });

    expect(result).toEqual({ error: 'That workspace URL is already taken', field: 'url' });
    // A URL someone typed is never swapped for another one.
    expect(mockBatch).toHaveBeenCalledOnce();
  });

  it('uses a similar URL when one made from the name is taken', async () => {
    allowCreate();
    mockInsert.mockImplementation(() => ({ values: () => ({}) }));
    mockBatch
      .mockRejectedValueOnce(Object.assign(new Error('Failed query'), { cause: { code: '23505' } }))
      .mockResolvedValue([]);

    const result = await createWorkspace({ name: 'My WS', url: 'my-ws', urlFromName: true });

    expect(result).toEqual({ slug: 'my-ws-2' });
    expect(mockBatch).toHaveBeenCalledTimes(2);
  });

  it('returns a generic error for other database failures', async () => {
    allowCreate();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockInsert.mockImplementation(() => ({ values: () => ({}) }));
    mockBatch.mockRejectedValue(new Error('connection reset'));

    const result = await createWorkspace({ name: 'My WS', url: 'my-ws' });

    expect(result).toEqual({ error: 'Failed to create workspace. Please try again.' });
  });

  it('returns a validation error for an empty name without writing', async () => {
    allowCreate();
    const result = await createWorkspace({ name: '', url: 'my-ws' });
    expect(result).toEqual({ error: 'Workspace name is required' });
    expect(mockBatch).not.toHaveBeenCalled();
  });

  it('enforces the slug format on the server', async () => {
    allowCreate();
    const result = await createWorkspace({ name: 'My WS', url: 'Not A Slug!' });
    expect(result.error).toMatch(/lowercase letters, numbers, and hyphens/);
    expect(mockBatch).not.toHaveBeenCalled();
  });
});
