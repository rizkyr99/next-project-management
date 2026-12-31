import { test, expect } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';
import { E2E_CRON_SECRET } from './helpers/cron';
import { testDb } from './helpers/db';
import { endTrial } from './helpers/plan';

/** Prepaid plans turn features on like a card subscription, until the grace days are over. */
test('a prepaid plan unlocks its features, then ends', async ({ page, request }) => {
  const s = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const slug = `prepaid-${s}`;
  await registerAndLogin(page, `prepaid+${s}@example.com`, 'Pia Prepaid');
  await page.goto('/create-workspace');
  await page.getByLabel('Workspace Name').fill(`Prepaid ${s}`);
  await page.getByRole('button', { name: /create workspace/i }).click();
  await expect(page).toHaveURL(new RegExp(`/workspaces/${slug}$`), { timeout: 15000 });
  await endTrial(slug);
  const sql = await testDb();

  const plans = page.getByRole('list', { name: 'Your workspaces' });
  await page.goto('/settings/billing');
  await expect(plans).toContainText('Free');
  const locked = page.getByRole('button', { name: 'See what Pro adds' });
  await page.goto(`/workspaces/${slug}/timeline`);
  await expect(locked).toBeVisible({ timeout: 15000 });

  await sql`update workspace set prepaid_plan = 'pro', prepaid_ends_at = now() + interval '20 days' where slug = ${slug}`;
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Timeline' })).toBeVisible();
  await expect(locked).toHaveCount(0);
  await page.goto('/settings/billing');
  await expect(plans).toContainText('Pro');

  // The daily job's queries know about prepaid plans.
  const cron = await request.get('/api/cron/daily', { headers: { authorization: `Bearer ${E2E_CRON_SECRET}` } });
  expect(cron.status()).toBe(200);

  // Ended yesterday: still on. Ended four days ago: Free.
  await sql`update workspace set prepaid_ends_at = now() - interval '1 day' where slug = ${slug}`;
  await page.goto('/settings/billing');
  await expect(plans).toContainText('Pro');
  await sql`update workspace set prepaid_ends_at = now() - interval '4 days' where slug = ${slug}`;
  await page.reload();
  await expect(plans).toContainText('Free');
});
