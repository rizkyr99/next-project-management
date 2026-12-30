import { test, expect } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';
import { addTask } from './helpers/tasks';
import { testDb } from './helpers/db';
import { endTrial } from './helpers/plan';

/**
 * Milestones: phases with a date, each showing how many of its tasks are
 * done. Added in the Milestones view, picked on each task, filterable, and
 * drawn on the timelines. Pro and Studio only.
 */
test('milestones: add, put tasks in them, progress, filter, timeline, Pro only', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1400, height: 1000 });
  const s = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const slug = `ms-${s}`;
  await registerAndLogin(page, `ms+${s}@example.com`, 'Mia Stone');
  await page.goto('/create-workspace');
  await page.getByPlaceholder('e.g. Tide Corp Design').fill(`Milestones ${s}`);
  await page.getByPlaceholder('e.g. tide-corp-design').fill(slug);
  await page.getByRole('button', { name: /create workspace/i }).click();
  await expect(page).toHaveURL(new RegExp(`/workspaces/${slug}$`), { timeout: 15000 });

  await page.getByRole('button', { name: 'Add project' }).click();
  await page.getByLabel('Name').fill('Website');
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/, { timeout: 15000 });
  await expect(page.getByRole('heading', { name: 'Website', level: 1 })).toBeVisible({ timeout: 15000 });
  const projectUrl = new URL(page.url()).pathname;
  const projectId = projectUrl.split('/').pop()!;
  for (const title of ['Wireframes', 'Build', 'Copy']) await addTask(page, 'To Do', title);

  // On the trial (Studio): an empty Milestones view, then add two.
  const views = page.getByRole('group', { name: 'View' });
  await views.getByRole('button', { name: 'Milestones' }).click();
  await expect(page).toHaveURL(/view=milestones/);
  await expect(page.getByText('No milestones yet')).toBeVisible();
  const add = async (name: string, date: string) => {
    await page.getByRole('button', { name: 'Add milestone' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Add a milestone' });
    await dialog.getByLabel('Name').fill(name);
    await dialog.getByLabel('Date').fill(date);
    await dialog.getByRole('button', { name: 'Add milestone' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name, level: 3 })).toBeVisible({ timeout: 15000 });
  };
  await add('Launch', '2027-08-20');
  await add('Design sign-off', '2027-07-30');

  // Listed by date, each still empty.
  const cards = page.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 3 }) });
  await expect(cards).toHaveCount(2);
  expect(await cards.getByRole('heading', { level: 3 }).allTextContents()).toEqual(['Design sign-off', 'Launch']);
  const design = page.getByRole('listitem', { name: 'Design sign-off' });
  await expect(design.getByText('0 of 0 done')).toBeVisible();

  // Put Wireframes and Build in "Design sign-off" from the task panel.
  await page.goto(projectUrl);
  for (const title of ['Wireframes', 'Build']) {
    await page.getByRole('button', { name: `Open task ${title}` }).click();
    const sheet = page.getByRole('dialog', { name: title });
    await sheet.getByRole('combobox', { name: 'Milestone' }).click();
    await page.getByRole('option', { name: /^Design sign-off/ }).click();
    await expect(sheet.getByRole('combobox', { name: 'Milestone' })).toHaveText(/Design sign-off/);
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  }
  // Wireframes is done (the last column).
  const sql = await testDb();
  await sql`update task set status_id = (select id from task_status where project_id = ${projectId} order by "order" desc limit 1)
    where project_id = ${projectId} and title = 'Wireframes'`;

  await page.goto(`${projectUrl}?view=milestones`);
  await expect(design.getByText('1 of 2 done')).toBeVisible({ timeout: 15000 });
  await expect(design.getByRole('progressbar', { name: 'Design sign-off progress' })).toHaveAttribute('aria-valuenow', '50');
  await expect(design.getByRole('button', { name: /Wireframes/ })).toBeVisible();
  await expect(page.getByText('1 task isn’t in a milestone.')).toBeVisible();
  // A task opens from its milestone.
  await design.getByRole('button', { name: /Build/ }).click();
  await expect(page.getByRole('dialog', { name: 'Build' })).toBeVisible();
  await page.keyboard.press('Escape');

  // The page's filters narrow the task lists; progress still counts every task.
  await page.goto(`${projectUrl}?view=milestones&q=Build`);
  await expect(design.getByRole('button', { name: /Build/ })).toBeVisible({ timeout: 15000 });
  await expect(design.getByRole('button', { name: /Wireframes/ })).toHaveCount(0);
  await expect(design.getByText('1 of 2 done')).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'Launch' }).getByText('No tasks yet.')).toBeVisible();
  await page.goto(`${projectUrl}?view=milestones`);

  // Rename one.
  await page.getByRole('button', { name: 'Launch actions' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit milestone' });
  await edit.getByLabel('Name').fill('Go live');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Go live', level: 3 })).toBeVisible({ timeout: 15000 });

  // The milestone filter, on the board.
  await page.goto(projectUrl);
  await page.getByRole('button', { name: 'Filters' }).click();
  await page.getByRole('combobox', { name: 'Milestone' }).click();
  await page.getByRole('option', { name: 'No milestone' }).click();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/milestone=none/);
  await expect(page.getByRole('button', { name: 'Open task Copy' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open task Build' })).toHaveCount(0);
  await expect(page.getByLabel('Active filters')).toContainText('Milestone:No milestone');

  // Timeline labels leave out the year when it's the current one.
  const y27 = new Date().getFullYear() === 2027 ? '' : ', 2027';

  // On the project timeline: a Milestones row with both diamonds.
  await page.goto(`${projectUrl}?view=timeline&tstart=2027-07-26`);
  const markers = page.getByRole('list', { name: 'Milestones' });
  await expect(markers.getByRole('listitem')).toHaveCount(2, { timeout: 15000 });
  await expect(markers.getByText(`Milestone Design sign-off, due Jul 30${y27}, 1 of 2 done`)).toBeAttached();

  // And on the workspace timeline, on the project's row.
  await sql`update task set start_date = '2027-07-26', due_date = ${new Date(Date.UTC(2027, 6, 28, 12))}
    where project_id = ${projectId} and title = 'Build'`;
  await page.goto(`/workspaces/${slug}/timeline?tstart=2027-07-26`);
  const website = page.getByRole('group', { name: 'Website' });
  await expect(website.getByText(`Milestone Go live, due Aug 20${y27}, no tasks`)).toBeAttached({ timeout: 15000 });

  // Deleting a milestone keeps its tasks.
  await page.goto(`${projectUrl}?view=milestones`);
  await page.getByRole('button', { name: 'Design sign-off actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Its 2 tasks stay in the project, without a milestone.');
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'Design sign-off', level: 3 })).toHaveCount(0, { timeout: 15000 });
  await expect(page.getByText('3 tasks aren’t in a milestone.')).toBeVisible();
  const [{ n }] = await sql`select count(*)::int as n from task where project_id = ${projectId}`;
  expect(n).toBe(3);

  // On Free (after a downgrade), existing milestones stay to tidy up: remove or delete only.
  await sql`update task set milestone_id = (select id from milestone where project_id = ${projectId} and name = 'Go live')
    where project_id = ${projectId} and title = 'Copy'`;
  await endTrial(slug);
  await page.goto(`${projectUrl}?view=milestones`);
  await expect(views.getByRole('button', { name: 'Milestones Pro' })).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Milestones are part of Pro. You can still delete these')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Go live', level: 3 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add milestone' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Go live actions' }).click();
  await expect(page.getByRole('menuitem', { name: 'Edit' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // The task panel offers only Remove.
  await page.getByRole('listitem', { name: 'Go live' }).getByRole('button', { name: /Copy/ }).click();
  const copy = page.getByRole('dialog', { name: 'Copy' });
  await expect(copy.getByRole('combobox', { name: 'Milestone' })).toHaveCount(0);
  await copy.getByRole('button', { name: 'Remove' }).click();
  await expect(copy.getByRole('button', { name: 'Remove' })).toHaveCount(0, { timeout: 15000 });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listitem', { name: 'Go live' }).getByText('0 of 0 done')).toBeVisible({ timeout: 15000 });

  // With the last one deleted, the view is the upgrade prompt.
  await page.getByRole('button', { name: 'Go live actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'Plan the project in phases' })).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: 'See what Pro adds' }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Plan in phases with milestones in Pro' })).toBeVisible();
});
