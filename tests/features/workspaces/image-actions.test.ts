import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { chain } from '../../helpers/db-mock';

const db = vi.hoisted(() => ({ select: vi.fn(), update: vi.fn() }));
const storage = vi.hoisted(() => ({
  saveFile: vi.fn(),
  deleteFile: vi.fn(),
  readFileStream: vi.fn(),
  storageAvailable: vi.fn(),
}));
vi.mock('@/db/drizzle', () => ({ db }));
vi.mock('@/lib/storage', () => storage);
vi.mock('@/lib/auth', () => ({ auth: { api: { getSession: vi.fn() } } }));
vi.mock('@/lib/rate-limit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/rate-limit')>();
  return { ...actual, enforceRateLimit: vi.fn() };
});
vi.mock('next/headers', () => ({ headers: vi.fn(() => new Headers()) }));
vi.mock('next/server', () => ({ after: (fn: () => unknown) => fn() }));

import { GET } from '@/app/api/workspace-images/[workspaceId]/[file]/route';
import { auth } from '@/lib/auth';
import { removeWorkspaceImage, uploadWorkspaceImage } from '@/features/workspaces/image-actions';
import { workspaceImages } from '@/features/workspaces/workspace-image';

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
const written: Record<string, unknown>[] = [];
/** What each write required of the row, as SQL. */
const required: { sql: string; params: unknown[] }[] = [];

const as = (role: string | null) =>
  db.select.mockReturnValueOnce(chain(role ? [{ id: 'w1', slug: 'acme', name: 'Acme', role }] : []));
const current = (image: string | null) => db.select.mockReturnValueOnce(chain([{ image }]));
const nextWrite = (takesEffect: boolean) =>
  db.update.mockImplementationOnce(() => ({
    set: (v: Record<string, unknown>) => {
      written.push(v);
      return {
        where: (condition: SQL) => {
          const { sql, params } = new PgDialect().sqlToQuery(condition);
          required.push({ sql, params });
          return chain(takesEffect ? [{ id: 'w1' }] : []);
        },
      };
    },
  }));
const form = (bytes: Uint8Array = PNG) => {
  const f = new FormData();
  f.set('photo', new File([bytes as BlobPart], 'logo', { type: 'image/png' }));
  return f;
};

beforeEach(() => {
  vi.resetAllMocks();
  written.length = 0;
  required.length = 0;
  vi.mocked(auth.api.getSession).mockResolvedValue({ user: { id: 'u1', name: 'Ada' } } as never);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  storage.storageAvailable.mockReturnValue(true);
  storage.saveFile.mockResolvedValue(undefined);
  storage.deleteFile.mockResolvedValue(undefined);
});

describe('workspace image', () => {
  it.each(['member', 'guest', null])('is refused for %s', async (role) => {
    as(role);
    expect(await uploadWorkspaceImage('w1', form())).toEqual({ error: 'Not found.' });
    as(role);
    expect(await removeWorkspaceImage('w1')).toEqual({ error: 'Not found.' });
    expect(storage.saveFile).not.toHaveBeenCalled();
    expect(db.update).not.toHaveBeenCalled();
  });

  it.each(['owner', 'admin'])('an %s can replace it; the old file goes', async (role) => {
    as(role);
    current(workspaceImages.url('w1', `${ID}.webp`));
    nextWrite(true);
    const result = await uploadWorkspaceImage('w1', form());
    const image = (result as { image: string }).image;
    expect(image).toMatch(/^\/api\/workspace-images\/w1\/[0-9a-f-]{36}\.png$/);
    expect(written).toEqual([{ image }]);
    // Only while it's still the image that was read.
    expect(required).toEqual([
      {
        sql: '("workspace"."id" = $1 and "workspace"."image" = $2)',
        params: ['w1', workspaceImages.url('w1', `${ID}.webp`)],
      },
    ]);
    expect(storage.saveFile).toHaveBeenCalledWith(image.replace('/api/', ''), expect.any(ArrayBuffer), 'image/png');
    expect(storage.deleteFile.mock.calls).toEqual([[`workspace-images/w1/${ID}.webp`]]);
  });

  it('refuses anything that isn’t an image, and keeps no file when another change won', async () => {
    as('owner');
    expect(await uploadWorkspaceImage('w1', form(new TextEncoder().encode('<svg onload=alert(1)>')))).toEqual({
      error: 'Use a PNG, JPEG, GIF or WebP image.',
    });
    expect(storage.saveFile).not.toHaveBeenCalled();

    as('owner');
    current(null);
    nextWrite(false);
    expect(await uploadWorkspaceImage('w1', form())).toEqual({
      error: 'The image was changed somewhere else just now. Reload the page and try again.',
    });
    expect(required).toEqual([{ sql: '("workspace"."id" = $1 and "workspace"."image" is null)', params: ['w1'] }]);
    expect(storage.deleteFile).toHaveBeenCalledWith(storage.saveFile.mock.calls[0][0]);
  });

  it('removing clears it and deletes the file', async () => {
    as('admin');
    current(workspaceImages.url('w1', `${ID}.png`));
    nextWrite(true);
    expect(await removeWorkspaceImage('w1')).toEqual({ success: true });
    expect(written).toEqual([{ image: null }]);
    expect(storage.deleteFile).toHaveBeenCalledWith(`workspace-images/w1/${ID}.png`);
  });

  it('serves only its own folder’s images', async () => {
    const get = (workspaceId: string, file: string) =>
      GET(new Request('http://tide.test'), { params: Promise.resolve({ workspaceId, file }) });
    storage.readFileStream.mockResolvedValue(new Response('x').body);
    const ok = await get('w1', `${ID}.webp`);
    expect([ok.status, ok.headers.get('content-type')]).toEqual([200, 'image/webp']);
    expect(storage.readFileStream).toHaveBeenCalledWith(`workspace-images/w1/${ID}.webp`);
    expect((await get('..', `${ID}.webp`)).status).toBe(404);
    expect((await get('w1', 'secret.txt')).status).toBe(404);
  });
});
