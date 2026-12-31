import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chain } from '../../helpers/db-mock';

const { mockSelect, mockInsert, mockUpdate, mockDelete, mockBatch } = vi.hoisted(() => ({
  mockSelect: vi.fn(),
  mockInsert: vi.fn(),
  mockUpdate: vi.fn(),
  mockDelete: vi.fn(),
  mockBatch: vi.fn(),
}));
vi.mock('@/db/drizzle', () => ({
  db: { select: mockSelect, insert: mockInsert, update: mockUpdate, delete: mockDelete, batch: mockBatch, execute: () => chain([]) },
}));

import { answerConsentRequest, getConsentRequest } from '@/features/mcp/consent';

const request = {
  clientId: 'client1',
  redirectURI: 'http://localhost:9999/cb',
  scope: ['openid'],
  userId: 'u1',
  requireConsent: true,
  state: 's1',
};

function pending(overrides: Partial<typeof request> = {}, app: object | null = { name: 'Claude', disabled: false }) {
  mockSelect
    .mockReturnValueOnce(chain([{ id: 'v1', value: JSON.stringify({ ...request, ...overrides }) }]))
    .mockReturnValueOnce(chain(app ? [app] : []));
}

beforeEach(() => {
  vi.resetAllMocks();
  mockSelect.mockReturnValue(chain([]));
  mockBatch.mockImplementation((queries: unknown[]) => Promise.all(queries));
  mockInsert.mockReturnValue(chain([]));
  mockUpdate.mockReturnValue(chain([{ id: 'v1' }]));
  mockDelete.mockReturnValue(chain([{ id: 'v1' }]));
});

describe('getConsentRequest', () => {
  it('describes the app and where it returns to', async () => {
    pending();
    expect(await getConsentRequest('code', 'u1')).toMatchObject({
      appName: 'Claude',
      destination: { kind: 'device', label: 'localhost:9999' },
    });
  });

  it.each([
    ['someone else’s request', { userId: 'u2' }, undefined],
    ['an answered request', { requireConsent: false }, undefined],
    ['an unsafe return address', { redirectURI: 'javascript:alert(1)' }, undefined],
    ['a deleted app', {}, null],
    ['a disabled app', {}, { name: 'Claude', disabled: true }],
  ])('hides %s', async (_, overrides, app) => {
    pending(overrides, app);
    expect(await getConsentRequest('code', 'u1')).toBeNull();
  });

  it('hides an unknown or missing code', async () => {
    mockSelect.mockReturnValueOnce(chain([]));
    expect(await getConsentRequest('code', 'u1')).toBeNull();
    expect(await getConsentRequest('', 'u1')).toBeNull();
  });
});

describe('answerConsentRequest', () => {
  it('allow gives the app a new code and records the consent, together', async () => {
    pending();
    const url = new URL((await answerConsentRequest('old-code', 'u1', true))!);
    expect(url.searchParams.get('code')).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(url.searchParams.get('state')).toBe('s1');
    expect(mockInsert).toHaveBeenCalledOnce();
    expect(mockBatch).toHaveBeenCalledOnce();
  });

  it('cancel removes the request and tells the app', async () => {
    pending();
    const url = new URL((await answerConsentRequest('old-code', 'u1', false))!);
    expect(url.searchParams.get('error')).toBe('access_denied');
    expect(url.searchParams.has('code')).toBe(false);
    expect(mockDelete).toHaveBeenCalledOnce();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('writes nothing for someone else’s request', async () => {
    pending({ userId: 'u2' });
    expect(await answerConsentRequest('old-code', 'u1', true)).toBeNull();
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it.each([true, false])('counts one answer when two arrive at once (allow: %s)', async (allow) => {
    pending();
    mockUpdate.mockReturnValue(chain([]));
    mockDelete.mockReturnValue(chain([]));
    expect(await answerConsentRequest('old-code', 'u1', allow)).toBeNull();
  });
});
