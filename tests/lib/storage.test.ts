import { beforeEach, describe, expect, it, vi } from 'vitest';

const blob = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), del: vi.fn(), head: vi.fn() }));
vi.mock('@vercel/blob', () => blob);

import { deleteFiles, removeRefusedFile } from '@/lib/storage';

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'test-token');
  return () => vi.unstubAllEnvs();
});

describe('deleteFiles', () => {
  const keys = Array.from({ length: 201 }, (_, i) => `files/${i}`);

  it('deletes 200 files per request', async () => {
    await deleteFiles(keys, 0);
    expect(blob.del.mock.calls.map(([some]) => some.length)).toEqual([200, 1]);
  });

  it('tries a failed request again', async () => {
    blob.del.mockRejectedValueOnce(new Error('storage is busy'));
    await deleteFiles(['files/a'], 0);
    expect(blob.del).toHaveBeenCalledTimes(2);
  });

  it('still deletes the rest when one request keeps failing, then says which files are left', async () => {
    blob.del.mockImplementation(async (some: string[]) => {
      if (some.length === 200) throw new Error('storage is down');
    });
    await expect(deleteFiles(keys, 0)).rejects.toThrow(/Could not delete 200 stored files: files\/0, /);
    expect(blob.del).toHaveBeenCalledTimes(4);
    expect(blob.del).toHaveBeenLastCalledWith(['files/200']);
  });
});

describe('removeRefusedFile', () => {
  it("removes the file when its task or project is gone", async () => {
    await removeRefusedFile(new Error('insert failed', { cause: { code: '23503' } }), 'files/a');
    expect(blob.del).toHaveBeenCalledWith('files/a');
  });

  it('keeps the file on any other error: its row may have been saved', async () => {
    await removeRefusedFile(new Error('connection lost'), 'files/a');
    expect(blob.del).not.toHaveBeenCalled();
  });
});
