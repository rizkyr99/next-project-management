import { test, expect } from '@playwright/test';
import { PLAN_DETAILS } from '../lib/plans';
import { registerAndLogin } from './helpers/auth';

/** P4.1: the public site. */

test('the landing page is public and prices come from the shared plans', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/$/);
  await expect(page).toHaveTitle('Tide: project management for studios and agencies');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Client work, without the email chains.');
  await expect(page.getByRole('img', { name: /A Tide board for a client website/ })).toBeVisible();
  // How a client job runs, in four steps, with images from the real product.
  const steps = page.getByRole('region', { name: 'How a client job runs in Tide' });
  await expect(steps.getByRole('heading', { level: 3 })).toHaveText([
    'Break the job into phases',
    'Run the board, with the client in the room',
    'Get a clear yes, not a reply-all',
    'See every job on one timeline',
  ]);
  await expect(page.getByRole('img', { name: /in the Milestones view/ })).toBeAttached();
  await expect(page.getByRole('img', { name: /What a client sees/ })).toBeAttached();
  await expect(page.getByRole('img', { name: /asked for approval on the Visual design task/ })).toBeAttached();
  await expect(page.getByRole('img', { name: /The workspace timeline/ })).toBeAttached();

  // Same numbers as in-app billing (lib/plans.ts).
  const pricing = page.getByRole('region', { name: 'Pricing' });
  for (const plan of Object.values(PLAN_DETAILS)) {
    await expect(pricing.getByRole('region', { name: plan.name })).toContainText(`$${plan.priceMonthly}`);
  }

  // FAQ answers open without JavaScript (native <details>).
  await page.getByText('What does my client see?').click();
  await expect(page.getByText(/Only the projects you share with them\. On those/)).toBeVisible();

  await page.getByRole('banner').getByRole('link', { name: 'Start free trial' }).click();
  await expect(page).toHaveURL(/\/register$/);
});

test('marketing, pricing, privacy and terms are public; robots, sitemap and icons resolve', async ({ page, request }) => {
  for (const [path, heading] of [
    ['/features', 'Everything your studio needs to ship, in one calm workspace.'],
    ['/mcp', 'Your AI agents, natively connected to Tide.'],
    ['/compare', 'Why small studios switch to Tide.'],
    ['/changelog', 'What’s new in Tide'],
    ['/pricing', 'Pricing'],
    ['/privacy', 'Privacy policy'],
    ['/terms', 'Terms of service'],
  ] as const) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
  }

  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /workspaces');
  expect(robots).toMatch(/Sitemap: .*\/sitemap\.xml/);
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('/pricing</loc>');
  expect(sitemap).not.toContain('/workspaces');
  for (const icon of ['/icon.svg', '/apple-icon.png']) {
    expect((await request.get(icon, { maxRedirects: 0 })).status()).toBe(200);
  }
});

test('signed-in people skip the landing page', async ({ page }) => {
  const s = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  await registerAndLogin(page, `mkt+${s}@example.com`, 'Marketing Visitor');
  await page.goto('/');
  // No workspace yet, so the app sends them to create one.
  await expect(page).toHaveURL(/\/create-workspace$/);
});

test('public pages fit a phone in both languages, with every page in the menu', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  for (const locale of ['en', 'id']) {
    await page.evaluate((l) => localStorage.setItem('tide-locale', l), locale);
    for (const path of ['/', '/features', '/mcp', '/compare', '/pricing', '/changelog', '/help']) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${locale} ${path}`).toBeLessThanOrEqual(0);
    }
  }
  await page.getByRole('banner').getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('menuitem')).toHaveText(['Fitur', 'MCP', 'Perbandingan', 'Harga', 'Pembaruan', 'Masuk']);
  await page.getByRole('menuitem', { name: 'Fitur' }).click();
  await expect(page).toHaveURL(/\/features$/);
});
