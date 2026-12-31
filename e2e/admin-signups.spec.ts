import { test, expect } from '@playwright/test';
import { E2E_ADMIN_EMAIL } from './helpers/admin';
import { registerAndLogin } from './helpers/auth';
import { testDb } from './helpers/db';

/** Admin → Signups shows how far people who signed up on their own got. */
test('signups: who got how far, without invited people; admins only', async ({ page, browser }) => {
  test.setTimeout(90_000);
  const s = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const sql = await testDb();
  const email = (who: string) => `${who}+${s}@example.com`;

  // Someone who set up a project and a task, and invited a client.
  await registerAndLogin(page, email('nina'), 'Nina New');
  await page.goto('/create-workspace');
  await page.getByLabel('Workspace Name').fill(`Signup ${s}`);
  await page.getByRole('button', { name: /create workspace/i }).click();
  await expect(page).toHaveURL(new RegExp(`/workspaces/signup-${s}$`), { timeout: 15000 });
  await page.goto('/admin/signups');
  await expect(page.getByRole('heading', { name: 'Signups' })).toHaveCount(0); // not an admin

  const [nina] = await sql`select u.id, w.id as ws from "user" u join workspace w on w.user_id = u.id where u.email = ${email('nina')}`;
  await sql`insert into activity_log (id, workspace_id, actor_id, action) values
    (gen_random_uuid()::text, ${nina.ws}, ${nina.id}, 'project.created'),
    (gen_random_uuid()::text, ${nina.ws}, ${nina.id}, 'task.created')`;
  // An invited client, who then signs up; and someone who stopped after the sign-up form.
  await sql`insert into workspace_invite (id, workspace_id, email, role, token, invited_by_user_id, expires_at)
    values (gen_random_uuid()::text, ${nina.ws}, ${email('cleo')}, 'guest', ${`t-${s}`}, ${nina.id}, now() + interval '7 days')`;
  await sql`insert into "user" (id, name, email, email_verified, updated_at) values
    (gen_random_uuid()::text, 'Cleo Client', ${email('cleo')}, false, now()),
    (gen_random_uuid()::text, 'Stan Stopped', ${email('stan')}, false, now())`;
  // Nina hands the workspace to Tom, who joined it: the setup stays hers, and Tom isn't a signup of his own.
  const [tom] = await sql`insert into "user" (id, name, email, email_verified, updated_at) values
    (gen_random_uuid()::text, 'Tom Taker', ${email('tom')}, false, now()) returning id`;
  await sql`insert into member (id, workspace_id, user_id, role) values (gen_random_uuid()::text, ${nina.ws}, ${tom.id}, 'owner')`;
  await sql`update member set role = 'admin' where workspace_id = ${nina.ws} and user_id = ${nina.id}`;
  await sql`update workspace set user_id = ${tom.id} where id = ${nina.ws}`;
  await sql`insert into activity_log (id, workspace_id, actor_id, action) values
    (gen_random_uuid()::text, ${nina.ws}, ${nina.id}, 'member.ownership_transferred')`;
  // Other tests sign people up at the same time: dates just ahead keep these four on the first page.
  await sql`update "user" set created_at = now() + interval '10 minutes'
    where email in (${email('nina')}, ${email('cleo')}, ${email('stan')}, ${email('tom')})`;

  // The admin address is fixed, so a run on the same database starts by removing the last one.
  await sql`delete from "user" where email = ${E2E_ADMIN_EMAIL}`;
  const context = await browser.newContext();
  const admin = await context.newPage();
  await registerAndLogin(admin, E2E_ADMIN_EMAIL, 'Ada Admin');
  await sql`update "user" set email_verified = true where email = ${E2E_ADMIN_EMAIL}`;
  await admin.goto('/admin/signups?days=30');
  await expect(admin.getByRole('heading', { name: 'Signups' })).toBeVisible({ timeout: 15000 });
  await expect(admin.getByRole('list', { name: 'Steps reached' }).getByRole('listitem')).toHaveCount(6);

  const cells = (who: string) => admin.getByRole('row').filter({ hasText: email(who) }).getByRole('cell');
  // Every step but the last, as the first week isn't over (Tom is the teammate).
  for (const i of [2, 3, 4, 5]) await expect(cells('nina').nth(i).getByRole('img', { name: 'Yes' })).toBeVisible();
  await expect(cells('nina').nth(6)).toHaveText('Too early');
  await expect(cells('stan').nth(1)).toHaveText('None yet');
  // Invited, so not a signup of their own.
  await expect(cells('cleo')).toHaveCount(0);
  await expect(cells('tom')).toHaveCount(0);
  await context.close();
});
