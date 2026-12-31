import { test, expect } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';

test.describe('Workspace creation', () => {
  test('create-workspace page renders for authenticated user', async ({ page }) => {
    await registerAndLogin(page, `ws-render+${Date.now()}@example.com`);
    await page.goto('/create-workspace');
    await expect(page.getByRole('heading', { name: /create your workspace/i })).toBeVisible();
  });

  test('shows validation errors on empty submit', async ({ page }) => {
    await registerAndLogin(page, `ws-val+${Date.now()}@example.com`);
    await page.goto('/create-workspace');
    await page.getByRole('button', { name: /create workspace/i }).click();
    await expect(page.getByText(/workspace name is required/i)).toBeVisible();
    await expect(page.getByText(/workspace url is required/i)).toBeVisible();
  });

  test('shows error for invalid URL format', async ({ page }) => {
    await registerAndLogin(page, `ws-url+${Date.now()}@example.com`);
    await page.goto('/create-workspace');
    await page.getByPlaceholder('e.g. Tide Corp Design').fill('My Workspace');
    await page.getByPlaceholder('e.g. tide-corp-design').fill('Invalid URL!!');
    await page.getByRole('button', { name: /create workspace/i }).click();
    await expect(page.getByText(/lowercase letters, numbers, and hyphens/i)).toBeVisible();
  });

  test('successfully creates workspace and redirects', async ({ page }) => {
    await registerAndLogin(page, `ws-create+${Date.now()}@example.com`);
    await page.goto('/create-workspace');

    const slug = `test-ws-${Date.now()}`;
    await page.getByPlaceholder('e.g. Tide Corp Design').fill('Test Workspace');
    await page.getByPlaceholder('e.g. tide-corp-design').fill(slug);
    await page.getByRole('button', { name: /create workspace/i }).click();

    await expect(page).toHaveURL(new RegExp(`/workspaces/${slug}`), { timeout: 10000 });
  });

  test('fills the URL in from the name, and finds a free one when it is taken', async ({ page }) => {
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    await registerAndLogin(page, `ws-auto+${stamp}@example.com`);
    const url = page.getByLabel('Workspace URL');

    await page.goto('/create-workspace');
    await page.getByLabel('Workspace Name').fill(`Café Studio ${stamp}`);
    await expect(url).toHaveValue(`cafe-studio-${stamp}`);
    // A URL you typed stays when the name changes; clearing it follows the name again.
    await url.fill('my-own');
    await page.getByLabel('Workspace Name').fill(`Studio ${stamp}`);
    await expect(url).toHaveValue('my-own');
    await url.fill('');
    await page.getByLabel('Workspace Name').fill(`Cafe Studio ${stamp}`);
    await expect(url).toHaveValue(`cafe-studio-${stamp}`);
    await page.getByRole('button', { name: /create workspace/i }).click();
    await expect(page).toHaveURL(new RegExp(`/workspaces/cafe-studio-${stamp}$`), { timeout: 15000 });

    // Same name again: a similar URL, no error to solve. The button stays off
    // while the workspace opens, so a second click can't create a third one.
    await page.goto('/create-workspace');
    let letItOpen = () => {};
    const held = new Promise<void>((resolve) => (letItOpen = resolve));
    await page.route(`**/workspaces/cafe-studio-${stamp}-2?*`, async (route) => {
      await held;
      await route.continue();
    });
    await page.getByLabel('Workspace Name').fill(`Cafe Studio ${stamp}`);
    const submit = page.getByRole('button', { name: /create workspace/i });
    // Asking for the new workspace's page means it was created. (Waiting for the
    // form's own response to finish can hang: the page moves on before it's read.)
    const opening = page.waitForRequest((r) => r.url().includes(`/workspaces/cafe-studio-${stamp}-2?`));
    await submit.click();
    await opening;
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/\/create-workspace$/);
    await expect(submit).toBeDisabled();
    letItOpen();
    await expect(page).toHaveURL(new RegExp(`/workspaces/cafe-studio-${stamp}-2$`), { timeout: 15000 });

    // Typed by hand and taken: say so on the field.
    await page.goto('/create-workspace');
    await page.getByLabel('Workspace Name').fill('Another');
    await url.fill(`cafe-studio-${stamp}`);
    await page.getByRole('button', { name: /create workspace/i }).click();
    await expect(page.getByText('That workspace URL is already taken')).toBeVisible();
    await expect(url).toBeFocused();
  });

  test('the switcher dialog fills the URL in too, and Cancel only closes it', async ({ page }) => {
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    await registerAndLogin(page, `ws-dialog+${stamp}@example.com`);
    await page.goto('/create-workspace');
    await page.getByLabel('Workspace Name').fill(`First ${stamp}`);
    await page.getByRole('button', { name: /create workspace/i }).click();
    const first = new RegExp(`/workspaces/first-${stamp}$`);
    await expect(page).toHaveURL(first, { timeout: 15000 });

    const dialog = page.getByRole('dialog', { name: 'Add workspace' });
    const openDialog = async () => {
      if (!(await page.getByRole('menuitem', { name: 'Add workspace' }).isVisible())) {
        await page.getByRole('button', { name: new RegExp(`First ${stamp}`) }).click();
      }
      await page.getByRole('menuitem', { name: 'Add workspace' }).click();
    };
    await openDialog();
    await dialog.getByLabel('Workspace Name').fill('Second');
    await expect(dialog.getByLabel('Workspace URL')).toHaveValue('second');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(first);

    await openDialog();
    await dialog.getByLabel('Workspace Name').fill(`Second ${stamp}`);
    await dialog.getByRole('button', { name: /create workspace/i }).click();
    await expect(page).toHaveURL(new RegExp(`/workspaces/second-${stamp}$`), { timeout: 15000 });
    await expect(dialog).toBeHidden();

    // With more than one workspace, Billing links to the list of their plans.
    await page.goto(`/workspaces/second-${stamp}/settings?tab=billing`);
    await page.getByRole('link', { name: /all your workspaces/ }).click();
    await expect(page.getByRole('list', { name: 'Your workspaces' }).getByRole('listitem')).toHaveCount(2);
  });

  test('unauthenticated user is redirected to login', async ({ page }) => {
    await page.goto('/create-workspace');
    await expect(page).toHaveURL(/\/login/);
  });
});
