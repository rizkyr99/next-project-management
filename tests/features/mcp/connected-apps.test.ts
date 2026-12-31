import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chain } from '../../helpers/db-mock';

const { mockSelect, mockInsert, mockDelete, mockBatch } = vi.hoisted(() => ({
  mockSelect: vi.fn(),
  mockInsert: vi.fn(),
  mockDelete: vi.fn(),
  mockBatch: vi.fn(),
}));
vi.mock('@/db/drizzle', () => ({
  db: { select: mockSelect, insert: mockInsert, delete: mockDelete, batch: mockBatch, execute: () => chain([]) },
}));

import { disconnectConnectedApp, getConnectedApps } from '@/features/mcp/connected-apps';

beforeEach(() => {
  vi.resetAllMocks();
  mockInsert.mockReturnValue(chain([]));
  mockDelete.mockReturnValue(chain([]));
  mockBatch.mockImplementation((queries: unknown[]) => Promise.all(queries));
});

describe('getConnectedApps', () => {
  const day = (n: number) => new Date(Date.UTC(2026, 11, n));
  const row = {
    clientId: 'c1',
    name: 'Claude',
    redirectUrls: 'https://claude.ai/cb,https://other.example/cb',
    firstTokenAt: day(2),
    lastActiveAt: day(9),
    allowedAt: day(1),
  };

  it('shows when it was allowed, or its first use for apps from before Tide asked', async () => {
    mockSelect.mockReturnValue(chain([row, { ...row, clientId: 'c2', name: null, allowedAt: null }]));
    expect(await getConnectedApps('u1')).toEqual([
      {
        clientId: 'c1',
        name: 'Claude',
        destination: { kind: 'website', label: 'claude.ai' },
        connectedAt: day(1),
        lastActiveAt: day(9),
      },
      expect.objectContaining({ clientId: 'c2', name: 'An unnamed app', connectedAt: day(2) }),
    ]);
  });

  it('still lists an app with an address it can’t show', async () => {
    mockSelect.mockReturnValue(chain([{ ...row, redirectUrls: 'javascript:alert(1)' }]));
    expect((await getConnectedApps('u1'))[0].destination).toBeNull();
  });
});

describe('disconnectConnectedApp', () => {
  it.each([
    ['with tokens', [{ id: 't1' }], []],
    ['allowed but without a token yet', [], [{ id: 'c1' }]],
  ])('refuses an app %s, in one transaction', async (_, tokens, consents) => {
    mockSelect.mockReturnValueOnce(chain(tokens)).mockReturnValueOnce(chain(consents));
    await disconnectConnectedApp('u1', 'c1');
    expect(mockInsert).toHaveBeenCalledOnce();
    expect(mockDelete).toHaveBeenCalledTimes(2);
    expect(mockBatch.mock.calls[1][0]).toHaveLength(4);
  });

  it('writes nothing for an app this person never connected', async () => {
    mockSelect.mockReturnValue(chain([]));
    await disconnectConnectedApp('u1', 'c1');
    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
  });
});
