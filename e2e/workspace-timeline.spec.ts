import { test, expect } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';
import { addTask } from './helpers/tasks';
import { testDb } from './helpers/db';
import { endTrial, makePro } from './helpers/plan';

/**
 * The workspace timeline: every active project's scheduled tasks on one
 * roadmap, grouped by project, with deadlines. Pro and Studio only.
 */
test('workspace timeline: projects side by side, filters, open a task, Pro only', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1400, height: 1000 });
  const s = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const slug = `wtl-${s}`;
  await registerAndLogin(page, `wtl+${s}@example.com`, 'Tim Line');
  await page.goto('/create-workspace');
  await page.getByPlaceholder('e.g. Tide Corp Design').fill(`Timeline ${s}`);
  await page.getByPlaceholder('e.g. tide-corp-design').fill(slug);
  await page.getByRole('button', { name: /create workspace/i }).click();
  await expect(page).toHaveURL(new RegExp(`/workspaces/${slug}$`), { timeout: 15000 });

  const createProject = async (name: string, tasks: string[]) => {
    const before = new URL(page.url()).pathname;
    await page.getByRole('button', { name: 'Add project' }).click();
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Create project' }).click();
    // A new project's page, not the one already open (the second project is created from the first's page).
    await page.waitForURL((url) => /\/projects\/[0-9a-f-]{36}$/.test(url.pathname) && url.pathname !== before, {
      timeout: 15000,
    });
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible({ timeout: 15000 });
    for (const title of tasks) await addTask(page, 'To Do', title);
    return new URL(page.url()).pathname.split('/').pop()!;
  };
  const web = await createProject('Website', ['Wireframes', 'Build']);
  const app = await createProject('Mobile app', ['Prototype', 'Undated']);

  // July 2027. Mobile app starts first, so it's listed first.
  const sql = await testDb();
  const noon = (day: number) => new Date(Date.UTC(2027, 6, day, 12));
  await sql`update task set start_date = '2027-07-12', due_date = ${noon(16)} where project_id = ${web} and title = 'Wireframes'`;
  await sql`update task set start_date = '2027-07-19', due_date = ${noon(30)} where project_id = ${web} and title = 'Build'`;
  await sql`update task set start_date = '2027-07-05', due_date = ${noon(9)} where project_id = ${app} and title = 'Prototype'`;
  await sql`update project set deadline = '2027-08-06', status = 'at_risk' where id = ${web}`;

  // On the trial (Studio): the timeline is there, linked from the sidebar.
  await page.getByRole('link', { name: 'Timeline' }).click();
  await expect(page).toHaveURL(new RegExp(`/workspaces/${slug}/timeline`));
  await expect(page.getByRole('heading', { name: 'Timeline', level: 1 })).toBeVisible({ timeout: 15000 });
  // The view fits to the earliest task (Getting started's, around today); jump to July 2027.
  await page.goto(`/workspaces/${slug}/timeline?tstart=2027-07-05`);

  // Every new workspace has the "Getting started" project too; it's dated around today.
  const groups = page.getByRole('group').filter({ has: page.getByRole('button', { name: /tasks$/ }) });
  await expect(groups).toHaveCount(3);
  const names = await groups.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
  expect(names).toEqual(['Getting started', 'Mobile app', 'Website']);
  const website = page.getByRole('group', { name: 'Website' });
  await expect(website.getByText('At risk · Due Aug 6, 2027')).toBeVisible();
  await expect(website.getByRole('button', { name: /^Wireframes, Jul 12, 2027 – Jul 16, 2027/ })).toHaveCount(0);
  await expect(website.getByRole('link', { name: /^Wireframes, Jul 12, 2027 – Jul 16, 2027, To Do/ })).toBeVisible();
  // Undated tasks aren't drawn.
  await expect(page.getByRole('link', { name: /^Undated,/ })).toHaveCount(0);

  // Folding a project hides its tasks.
  await page.getByRole('button', { name: 'Hide Website tasks' }).click();
  await expect(website.getByRole('link', { name: /^Wireframes,/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show Website tasks' }).click();

  // Only one project.
  await page.getByRole('combobox', { name: 'Project' }).click();
  await page.getByRole('option', { name: 'Mobile app' }).click();
  await expect(page).toHaveURL(new RegExp(`project=${app}`));
  await expect(groups).toHaveCount(1);
  await expect(page.getByRole('group', { name: 'Mobile app' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Project' }).click();
  await page.getByRole('option', { name: 'All projects' }).click();
  await expect(groups).toHaveCount(3);

  // Hide done: Mobile app's only task is done, so it drops out; Website stays.
  await sql`update task set status_id = (select id from task_status where project_id = ${app} order by "order" desc limit 1)
    where project_id = ${app} and title = 'Prototype'`;
  await page.goto(`/workspaces/${slug}/timeline?tstart=2027-07-05&done=hide`);
  await expect(page.getByRole('group', { name: 'Website' })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('group', { name: 'Mobile app' })).toHaveCount(0);
  // A bookmarked project that no longer exists falls back to all projects.
  await page.goto(`/workspaces/${slug}/timeline?tstart=2027-07-05&project=00000000-0000-4000-8000-000000000000`);
  await expect(page.getByRole('group', { name: 'Website' })).toBeVisible({ timeout: 15000 });

  // A bar opens the task on its project's page.
  await website.getByRole('link', { name: /^Build, Jul 19, 2027 – Jul 30, 2027/ }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${web}\\?task=`), { timeout: 15000 });
  await expect(page.getByRole('dialog', { name: 'Build' })).toBeVisible({ timeout: 15000 });

  // Pro has it too.
  await makePro(slug, 'pro');
  await endTrial(slug);
  await page.goto(`/workspaces/${slug}/timeline`);
  await expect(page.getByRole('group', { name: 'Website' })).toBeVisible({ timeout: 15000 });

  // Free offers the upgrade instead.
  await sql`delete from subscription where workspace_id = (select id from workspace where slug = ${slug})`;
  await page.goto(`/workspaces/${slug}/timeline`);
  await expect(page.getByRole('heading', { name: 'Every project on one timeline' })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('group', { name: 'Website' })).toHaveCount(0);
  await page.getByRole('button', { name: 'See what Pro adds' }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'See every project on one timeline with Pro' })).toBeVisible();
});
