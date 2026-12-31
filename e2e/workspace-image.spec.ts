import { test, expect } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { registerAndLogin } from './helpers/auth';
import { testDb } from './helpers/db';

/** A workspace's image: set in Settings, shown in the switcher and to clients on a share link, then removed. */
test('set a workspace image, see it in the sidebar and on a share link, then remove it', async ({ page, browser }) => {
  test.setTimeout(60_000);
  const s = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  await registerAndLogin(page, `wsimage+${s}@example.com`, 'Wina Logo');
  const slug = `logo-${s}`;
  await page.goto('/create-workspace');
  await page.getByLabel('Workspace Name').fill(`Logo ${s}`);
  await page.getByRole('button', { name: /create workspace/i }).click();
  await expect(page).toHaveURL(new RegExp(`/workspaces/${slug}$`), { timeout: 15000 });

  await page.goto(`/workspaces/${slug}/settings`);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload image' }).click();
  await (await chooser).setFiles({
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: readFileSync(path.join(__dirname, 'fixtures', 'screenshot.png')),
  });
  await expect(page.getByText('Image updated')).toBeVisible({ timeout: 15000 });

  const sql = await testDb();
  const read = async () => (await sql`select id, image from workspace where slug = ${slug}`)[0];
  const { id, image } = await read();
  expect(image).toMatch(new RegExp(`^/api/workspace-images/${id}/[0-9a-f-]{36}\\.(webp|jpg)$`));
  const sidebar = page.locator('[data-slot="sidebar"]');
  await expect(sidebar.locator(`img[src="${image}"]`)).toBeVisible({ timeout: 10000 });

  // A client without an account sees it on a share link.
  const token = randomBytes(32).toString('base64url');
  await sql`update project set share_token = ${token} where workspace_id = ${id}`;
  const client = await browser.newContext();
  const shared = await client.newPage();
  await shared.goto(`/share/${token}`);
  await expect(shared.getByText(`Shared by Logo ${s}`)).toBeVisible();
  await expect(shared.locator(`header img[src="${image}"]`)).toBeVisible({ timeout: 10000 });
  await client.close();

  await page.getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('Image removed')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Upload image' })).toBeVisible();
  await expect(sidebar.locator('img[src^="/api/workspace-images/"]')).toHaveCount(0);
  expect((await read()).image).toBeNull();
  // Its file is deleted shortly after.
  await expect.poll(async () => (await page.request.get(`${image}?gone`)).status()).toBe(404);
});
