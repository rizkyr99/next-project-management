import { test, expect, type Page } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';
import { endTrial, makePro } from './helpers/plan';
import { PLAN_DETAILS } from '../lib/plans';

/**
 * Plans belong to workspaces and are priced flat per workspace via Polar.
 * Free stops Pro/Studio features and a fourth team member; Studio unlocks all
 * features and unlimited members.
 */

const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

async function invite(page: Page, email: string, role: 'Member' | 'Guest (client)') {
  const card = page.locator('[data-slot="card"]', { hasText: 'Invite members' });
  await card.getByPlaceholder('teammate@company.com').fill(email);
  await card.getByRole('combobox', { name: 'Role' }).click();
  await page.getByRole('option', { name: role }).click();
  if (role === 'Guest (client)') await card.getByRole('checkbox', { name: 'Acme website' }).check();
  await card.getByRole('button', { name: 'Send invite' }).click();
}

test('Free limits paid features and members; Studio lifts them; billing lives with the workspace', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const s = stamp();
  const slug = `bill-${s}`;
  const proPrice = PLAN_DETAILS.pro.priceMonthly;
  const studioPrice = PLAN_DETAILS.studio.priceMonthly;
  await registerAndLogin(page, `bill-owner+${s}@example.com`, 'Bea Owner');
  await page.goto('/create-workspace');
  await page.getByPlaceholder('e.g. Tide Corp Design').fill(`Billing ${s}`);
  await page.getByPlaceholder('e.g. tide-corp-design').fill(slug);
  await page.getByRole('button', { name: /create workspace/i }).click();
  await expect(page).toHaveURL(new RegExp(`/workspaces/${slug}$`), { timeout: 15000 });
  await endTrial(slug);
  await page.getByRole('button', { name: 'Add project' }).click();
  await page.getByLabel('Name').fill('Acme website');
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/, { timeout: 15000 });
  const projectUrl = new URL(page.url()).pathname;

  // Free: gated controls carry a Pro/Studio mark and open the upgrade prompt.
  const prompt = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Project options' }).click();
  await page.getByRole('menuitem', { name: 'Share link… Pro' }).click();
  await expect(prompt.getByRole('heading', { name: 'Share read-only links with Pro' })).toBeVisible();
  await expect(prompt).toContainText(`$${proPrice} a month flat`);
  await expect(prompt.getByRole('list', { name: 'Pro includes' })).toContainText('Read-only share links');
  await expect(prompt.getByRole('button', { name: 'Upgrade to Pro' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Project options' }).click();
  await page.getByRole('menuitem', { name: 'Save as template… Pro' }).click();
  await expect(prompt.getByRole('heading', { name: 'Save your own templates with Pro' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Free: no clients (Studio), and three team members, pending invites included.
  await page.goto(`/workspaces/${slug}/settings?tab=members`);
  const card = page.locator('[data-slot="card"]', { hasText: 'Invite members' });
  await card.getByRole('combobox', { name: 'Role' }).click();
  await page.getByRole('option', { name: 'Guest (client) Studio' }).click();
  await expect(prompt.getByRole('heading', { name: 'Invite clients with Studio' })).toBeVisible();
  await expect(prompt).toContainText(`$${studioPrice} a month flat`);
  await page.keyboard.press('Escape');
  await expect(card.getByRole('combobox', { name: 'Role' })).toHaveText('Member');
  await invite(page, `bill-a+${s}@example.com`, 'Member');
  await expect(page.getByRole('textbox', { name: 'Invite link', exact: true })).toBeVisible({ timeout: 15000 });
  await invite(page, `bill-b+${s}@example.com`, 'Member');
  await expect(page.getByText(`bill-b+${s}@example.com`).first()).toBeVisible({ timeout: 15000 });
  await invite(page, `bill-c+${s}@example.com`, 'Member');
  await expect(prompt.getByRole('heading', { name: 'Grow your team' })).toBeVisible();
  await page.keyboard.press('Escape');

  // The Billing tab: Free, 1 of 3 members, Pro and Studio cards.
  await page.goto(`/workspaces/${slug}/settings?tab=billing`);
  const billing = page.getByRole('tabpanel', { name: 'Billing' });
  await expect(billing).toContainText('Free, with no billing.');
  await expect(billing).toContainText('1 of 3');
  await expect(billing.getByRole('button', { name: 'Upgrade to Pro' })).toBeVisible();
  await expect(billing.getByRole('button', { name: 'Upgrade to Studio' })).toBeVisible();

  // On Studio the gates open, and billing shows the flat monthly cost.
  await makePro(slug, 'studio');
  await page.goto(`/workspaces/${slug}/settings?tab=members`);
  await invite(page, `bill-client+${s}@example.com`, 'Guest (client)');
  await expect(page.getByRole('textbox', { name: 'Invite link', exact: true })).toBeVisible({ timeout: 15000 });
  await invite(page, `bill-c+${s}@example.com`, 'Member');
  await expect(page.getByText(`bill-c+${s}@example.com`).first()).toBeVisible({ timeout: 15000 });
  await page.goto(projectUrl);
  await page.getByRole('button', { name: 'Project options' }).click();
  await page.getByRole('menuitem', { name: 'Share link…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create link' }).click();
  await expect(page.getByRole('textbox', { name: 'Share link' })).toBeVisible({ timeout: 15000 });

  await page.goto(`/workspaces/${slug}/settings?tab=billing`);
  await expect(billing.getByText('Studio', { exact: true })).toBeVisible();
  await expect(billing).toContainText(`$${studioPrice} / month (flat)`);
  await expect(billing.getByRole('button', { name: 'Upgrade to Studio' })).toHaveCount(0);

  // Account billing lists the workspace with its plan, linking to its Billing tab.
  await page.goto('/settings/billing');
  const list = page.getByRole('list', { name: 'Your workspaces' });
  await expect(list.getByRole('link', { name: new RegExp(`Billing ${s}`) })).toContainText('Studio');
  await expect(list.getByRole('link', { name: new RegExp(`Billing ${s}`) })).toHaveAttribute(
    'href',
    `/workspaces/${slug}/settings?tab=billing`,
  );
});
