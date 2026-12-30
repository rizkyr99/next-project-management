import { test, expect, type Browser, type Page } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { registerAndLogin } from './helpers/auth';
import { testDb } from './helpers/db';
import { makePro } from './helpers/plan';

/**
 * E4: makes the landing page's product screenshots from the real app, with
 * a believable studio (Northwind) and client (Acme). Not part of the normal
 * suite: run it on purpose against a production build,
 *
 *   MARKETING_SHOTS=1 E2E_SERVER=start npx playwright test marketing-shots
 *
 * and it writes public/marketing/*.webp (each with a -dark twin). The share
 * cards in public/og are made from those, so run this again after changing
 * either: add `-g "share cards"` for the cards alone.
 */
test.skip(!process.env.MARKETING_SHOTS, 'Set MARKETING_SHOTS=1 to regenerate the landing page screenshots.');

// In order: the share cards are made from the screenshots.
test.describe.configure({ mode: 'serial' });

const OUT = path.join(__dirname, '..', 'public', 'marketing');
const stamp = `${Date.now()}`;

/** "YYYY-MM-DD", `offset` days from today on this machine. */
function day(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function person(browser: Browser, email: string, name: string) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await registerAndLogin(page, email, name);
  const sql = await testDb();
  // A real account would have confirmed its address: no "verify your email" banner in the shots.
  await sql`update "user" set email_verified = true where email = ${email}`;
  return page;
}

/** Saves a PNG screenshot as a compact WebP next to the other marketing images. */
async function save(png: Buffer, name: string) {
  await mkdir(OUT, { recursive: true });
  await sharp(png).webp({ quality: 82 }).toFile(path.join(OUT, `${name}.webp`));
}

/** One shot in each theme: `name` and `name-dark`. */
async function saveBoth(page: Page, take: () => Promise<Buffer>, name: string) {
  const setDark = (dark: boolean) =>
    page.evaluate((d) => {
      document.documentElement.classList.toggle('dark', d);
      document.documentElement.style.colorScheme = d ? 'dark' : 'light';
    }, dark);
  await save(await take(), name);
  await setDark(true);
  await page.waitForTimeout(400); // colour transitions
  await save(await take(), `${name}-dark`);
  await setDark(false);
  await page.waitForTimeout(400); // the next shot must not catch it fading back
}

async function fromTemplate(page: Page, name: string, template: string, start: string) {
  const from = new URL(page.url()).pathname;
  await page.getByRole('button', { name: 'Add project' }).click();
  const dialog = page.getByRole('dialog', { name: 'Create new project' });
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByRole('combobox', { name: 'Start from' }).click();
  await page.getByRole('option', { name: template }).click();
  await dialog.getByLabel('Start date').fill(start);
  await dialog.getByRole('button', { name: 'Create project' }).click();
  await page.waitForURL((u) => u.pathname !== from && /\/projects\/[0-9a-f-]{36}$/.test(u.pathname), { timeout: 15000 });
  return new URL(page.url()).pathname;
}

async function openTask(page: Page, projectUrl: string, title: string) {
  const id = (await page.locator(`[aria-label="Open task ${title}"]`).getAttribute('data-testid'))!.replace(/^task-/, '');
  await page.goto(`${projectUrl}?task=${id}`);
  return page.getByRole('dialog', { name: title });
}

async function comment(page: Page, sheet: ReturnType<Page['getByRole']>, text: string, forClient = false) {
  const choice = sheet.getByRole('radiogroup', { name: 'Who sees this comment' });
  if (forClient) await choice.getByRole('radio', { name: 'Client can see' }).click();
  await sheet.getByPlaceholder(/Add (a|an internal) comment/).fill(text);
  await sheet.getByRole('button', { name: 'Send comment' }).click();
  const item = sheet.getByRole('list', { name: 'Comments' }).getByRole('listitem').filter({ hasText: text.slice(0, 24) });
  await expect(item).not.toHaveAttribute('aria-busy', 'true', { timeout: 15000 });
}

test('landing page screenshots (E4)', async ({ browser }) => {
  test.setTimeout(360_000);
  const slug = `northwind-${stamp}`;
  const owner = await person(browser, `maya+${stamp}@example.com`, 'Maya Chen');
  await owner.goto('/create-workspace');
  await owner.getByPlaceholder('e.g. Tide Corp Design').fill('Northwind Studio');
  await owner.getByPlaceholder('e.g. tide-corp-design').fill(slug);
  await owner.getByRole('button', { name: /create workspace/i }).click();
  await expect(owner).toHaveURL(new RegExp(`/workspaces/${slug}$`), { timeout: 15000 });
  await makePro(slug);

  const acme = await fromTemplate(owner, 'Acme website', 'Website build', day(-12));
  const globex = await fromTemplate(owner, 'Globex rebrand', 'Brand identity', day(-4));
  await fromTemplate(owner, 'Initech content', 'Content calendar', day(-1));
  const sql = await testDb();
  await sql`update project set client_name = 'Acme Co', deadline = ${day(34)}, status = 'on_track'
    where workspace_id = (select id from workspace where slug = ${slug}) and name = 'Acme website'`;
  await sql`update project set client_name = 'Globex', deadline = ${day(3)}, status = 'at_risk'
    where workspace_id = (select id from workspace where slug = ${slug}) and name = 'Globex rebrand'`;
  await sql`update project set client_name = 'Initech'
    where workspace_id = (select id from workspace where slug = ${slug}) and name = 'Initech content'`;
  // The getting-started tour isn't part of a studio's real week.
  await sql`delete from project where workspace_id = (select id from workspace where slug = ${slug}) and name = 'Getting started'`;

  // Sam from Acme joins as a client on the Acme project only.
  await owner.goto(`/workspaces/${slug}/settings?tab=members`);
  const card = owner.locator('[data-slot="card"]', { hasText: 'Invite members' });
  await card.getByPlaceholder('teammate@company.com').fill(`sam+${stamp}@example.com`);
  await card.getByRole('combobox', { name: 'Role' }).click();
  await owner.getByRole('option', { name: 'Guest (client)' }).click();
  await card.getByRole('checkbox', { name: 'Acme website' }).check();
  await card.getByRole('button', { name: 'Send invite' }).click();
  const link = card.getByRole('textbox', { name: 'Invite link', exact: true });
  await expect(link).toBeVisible({ timeout: 15000 });
  const invitePath = new URL(await link.inputValue()).pathname;
  const client = await person(browser, `sam+${stamp}@example.com`, 'Sam Rivera');
  await client.goto(invitePath);
  await client.getByRole('button', { name: 'Accept invite' }).click();
  await expect(client).toHaveURL(new RegExp(`/workspaces/${slug}$`), { timeout: 15000 });

  // The studio's side of the conversation on Visual design, then a request for sign-off.
  await owner.goto(acme);
  let sheet = await openTask(owner, acme, 'Visual design');
  await comment(owner, sheet, 'Both directions are in the Figma file. I’d lead with the darker blue.');
  await comment(owner, sheet, 'Here’s the homepage and two inner pages for your review, Sam.', true);
  const approval = sheet.getByRole('region', { name: 'Approval' });
  await approval.getByRole('button', { name: 'Request approval' }).click();
  await approval
    .getByRole('textbox', { name: 'Message to the client' })
    .fill('Homepage, About and Services are ready. Approve, or tell us what to change.');
  await approval.getByRole('button', { name: 'Send to client' }).click();
  await expect(approval.getByText('Waiting for the client')).toBeVisible({ timeout: 15000 });
  await expect(owner.locator('[aria-label="Open task Visual design"]')).toContainText('Awaiting approval', {
    timeout: 30000,
  });
  sheet = await openTask(owner, acme, 'Wireframes');
  await sheet.getByRole('region', { name: 'Approval' }).getByRole('button', { name: 'Request approval' }).click();
  await sheet.getByRole('region', { name: 'Approval' }).getByRole('button', { name: 'Send to client' }).click();
  await expect(sheet.getByText('Waiting for the client')).toBeVisible({ timeout: 15000 });
  await expect(owner.locator('[aria-label="Open task Wireframes"]')).toContainText('Awaiting approval', {
    timeout: 30000,
  });

  // Sam approves the wireframes and comments on the sitemap.
  await client.goto(acme);
  let clientSheet = await openTask(client, acme, 'Wireframes');
  await clientSheet.getByRole('region', { name: 'Approval' }).getByRole('button', { name: 'Approve' }).click();
  await expect(clientSheet.getByRole('list', { name: 'Approval history' })).toContainText('Approved', { timeout: 15000 });
  clientSheet = await openTask(client, acme, 'Sitemap and content plan');
  await comment(client, clientSheet, 'Can we add a Careers page? We’re hiring in spring.');

  // A studio mid-project, not one created a minute ago: a teammate, finished
  // work in Done, people on tasks, and a conversation that happened yesterday.
  const ws = (await sql`select id from workspace where slug = ${slug}`)[0].id as string;
  const jonas = `jonas-${stamp}`;
  await sql`insert into "user" (id, name, email, email_verified, created_at, updated_at)
    values (${jonas}, 'Jonas Weber', ${`jonas+${stamp}@example.com`}, true, now(), now())`;
  await sql`insert into member (id, workspace_id, user_id, role) values (${`m-${jonas}`}, ${ws}, ${jonas}, 'member')`;
  const maya = (await sql`select id from "user" where email = ${`maya+${stamp}@example.com`}`)[0].id as string;
  const move = async (project: string, titles: string[], column: string) => {
    await sql`update task set status_id = (
        select s.id from task_status s join project p on p.id = s.project_id
        where p.workspace_id = ${ws} and p.name = ${project} and s.name = ${column})
      where title = any(${titles}) and project_id = (select id from project where workspace_id = ${ws} and name = ${project})`;
  };
  await move('Acme website', ['Kickoff call', 'Sitemap and content plan', 'Wireframes'], 'Done');
  await move('Acme website', ['Visual design'], 'Client review');
  await move('Acme website', ['Copywriting'], 'In Progress');
  await move('Globex rebrand', ['Discovery workshop'], 'Done');
  await move('Globex rebrand', ['Competitor and market review', 'Moodboards'], 'In Progress');
  await move('Initech content', ['Plan the month'], 'Published');
  // Cards don't yet know a task in the last column is finished, so a past
  // due date there would show as overdue. Finished work keeps no due date here.
  await sql`update task set due_date = null where title = any(${[
    'Kickoff call',
    'Sitemap and content plan',
    'Wireframes',
    'Discovery workshop',
    'Plan the month',
  ]}) and project_id in (select id from project where workspace_id = ${ws})`;
  await move('Initech content', ['Social posts, week 1'], 'Writing');
  await sql`insert into task_assignee (task_id, user_id)
    select t.id, case when t.title in ('Visual design', 'Wireframes', 'Moodboards', 'Logo concepts', 'Build', 'Social posts, week 1')
      then ${jonas} else ${maya} end
    from task t join project p on p.id = t.project_id where p.workspace_id = ${ws}
    on conflict do nothing`;
  await sql`update comment set created_at = created_at - interval '19 hours', updated_at = null
    where task_id in (select t.id from task t join project p on p.id = t.project_id where p.workspace_id = ${ws})`;
  await sql`update task_approval set created_at = created_at - interval '20 hours',
      responded_at = responded_at - interval '17 hours'
    where task_id in (select t.id from task t join project p on p.id = t.project_id where p.workspace_id = ${ws})`;

  // 0. Each job planned in phases: [project, milestone, date, its tasks as [title, start, due]], in days from today.
  const phases: [string, string, number, [string, number, number][]][] = [
    ['Acme website', 'Discovery', -2, [['Kickoff call', -12, -12], ['Sitemap and content plan', -11, -7], ['Wireframes', -7, -2]]],
    ['Acme website', 'Design sign-off', 9, [['Visual design', -2, 8], ['Copywriting', -1, 8]]],
    ['Acme website', 'Launch', 34, [['Build', 9, 23], ['Testing and fixes', 23, 28], ['Client review round', 28, 30], ['Launch', 33, 33]]],
    ['Globex rebrand', 'Direction chosen', 12, [['Discovery workshop', -4, -4], ['Competitor and market review', -3, 2], ['Moodboards', 1, 5], ['Logo concepts', 5, 11]]],
    ['Globex rebrand', 'Brand handover', 31, [['Logo refinement', 12, 18], ['Colour and type system', 16, 21], ['Brand guidelines', 21, 28], ['Final files and handover', 28, 31]]],
  ];
  for (const [project, name, due, tasks] of phases) {
    const [{ id: projectId }] = await sql`select id from project where workspace_id = ${ws} and name = ${project}`;
    const [{ id }] = await sql`insert into milestone (id, project_id, name, due_date) values (gen_random_uuid()::text, ${projectId}, ${name}, ${day(due)}) returning id`;
    for (const [title, from, to] of tasks) {
      const rows = await sql`update task set milestone_id = ${id}, start_date = ${day(from)}, due_date = ${`${day(to)}T12:00:00Z`}
        where project_id = ${projectId} and title = ${title} returning id`;
      expect(rows, `${project}: ${title}`).toHaveLength(1);
    }
  }
  const globexDeadline = (offset: number) =>
    sql`update project set deadline = ${day(offset)} where workspace_id = ${ws} and name = 'Globex rebrand'`;
  await globexDeadline(32);

  // A narrower window, without the sidebar: names, progress and tasks all legible at half the page's width.
  await owner.setViewportSize({ width: 1060, height: 900 });
  await owner.goto(`${acme}?view=milestones`);
  const signOff = owner.getByRole('listitem', { name: 'Design sign-off' });
  await expect(signOff.getByText('0 of 2 done')).toBeVisible({ timeout: 15000 });
  await owner.waitForTimeout(800);
  await saveBoth(owner, () => owner.screenshot({ clip: { x: 257, y: 62, width: 803, height: 640 } }), 'milestones');
  await owner.setViewportSize({ width: 1440, height: 900 });

  await owner.goto(`/workspaces/${slug}/timeline?tzoom=months&tstart=${day(-14)}`);
  await expect(owner.getByRole('group', { name: 'Globex rebrand' })).toBeVisible({ timeout: 15000 });
  // Folded to its summary row, Acme leaves room for all three projects.
  await owner.getByRole('button', { name: 'Hide Acme website tasks' }).click();
  await expect(owner.getByRole('group', { name: 'Initech content' })).toBeInViewport();
  await owner.waitForTimeout(800);
  await saveBoth(owner, () => owner.screenshot({ clip: { x: 257, y: 145, width: 1183, height: 755 } }), 'workspace-timeline');

  // The shots below show a tight week: Globex due soon, and no past dates on finished cards.
  await globexDeadline(3);
  await sql`update task set start_date = null where project_id in (select id from project where workspace_id = ${ws})`;
  await sql`update task set due_date = null where title = any(${['Kickoff call', 'Sitemap and content plan', 'Wireframes', 'Discovery workshop']})
    and project_id in (select id from project where workspace_id = ${ws})`;

  // The hero: the studio's own board, and just its columns for phones.
  await owner.goto(acme);
  await expect(owner.locator('[aria-label="Open task Visual design"]')).toContainText('Awaiting approval', { timeout: 15000 });
  await owner.waitForTimeout(800);
  await saveBoth(owner, () => owner.screenshot({ clip: { x: 0, y: 0, width: 1440, height: 625 } }), 'board');
  const columns = (await owner.locator('[aria-label="Open task Build"]').boundingBox())!;
  await saveBoth(
    owner,
    () => owner.screenshot({ clip: { x: columns.x - 20, y: columns.y - 60, width: 750, height: 430 } }),
    'board-mobile',
  );

  // 1. The client's view: the request waiting for them, and the conversation.
  clientSheet = await openTask(client, acme, 'Visual design');
  const clientApproval = clientSheet.getByRole('region', { name: 'Approval' });
  await expect(clientApproval.getByRole('button', { name: 'Approve' })).toBeVisible();
  await clientApproval.scrollIntoViewIfNeeded();
  await client.waitForTimeout(500);
  const sheetBox = (await clientSheet.boundingBox())!;
  const fromBox = (await clientApproval.boundingBox())!;
  const toBox = (await clientSheet.getByRole('list', { name: 'Comments' }).boundingBox())!;
  await saveBoth(
    client,
    () =>
      client.screenshot({
        clip: { x: sheetBox.x, y: fromBox.y - 20, width: sheetBox.width, height: toBox.y + toBox.height - fromBox.y + 36 },
      }),
    'client-approval',
  );
  await client.keyboard.press('Escape');
  await expect(clientSheet).toBeHidden();
  await client.waitForTimeout(500);
  // The sidebar (only Acme, under "Shared with you") and the board, legible at half the page's width.
  await saveBoth(client, () => client.screenshot({ clip: { x: 0, y: 0, width: 960, height: 500 } }), 'client-board');

  // 2. The studio overview the next morning.
  await owner.goto(`/workspaces/${slug}`);
  await expect(owner.getByRole('list', { name: 'Client feedback' }).getByRole('link')).toHaveCount(2, { timeout: 15000 });
  await owner.waitForTimeout(800);
  const top = await owner.getByRole('list', { name: 'At a glance' }).boundingBox();
  const left = await owner.getByRole('region', { name: 'Due soon' }).boundingBox();
  const right = await owner.getByRole('region', { name: 'Client feedback' }).boundingBox();
  const pad = 24;
  const clip = {
    x: top!.x - pad,
    y: top!.y - pad,
    width: top!.width + pad * 2,
    height: Math.max(left!.y + left!.height, right!.y + right!.height) - top!.y + pad * 2,
  };
  await saveBoth(owner, () => owner.screenshot({ clip, fullPage: true }), 'overview');

  void globex;
});

/** The card people see when a page is shared: [file, headline, product shot]. */
const CARDS: [string, string, string | null][] = [
  ['home', 'Client work, without the email chains.', 'board'],
  ['features', 'Plan, work and sign off in one calm workspace.', 'milestones'],
  ['mcp', 'Your AI agents, natively connected to Tide.', null],
  ['compare', 'Flat pricing, client approvals built in.', 'client-approval'],
  ['pricing', 'One flat price for the whole workspace.', 'overview'],
  ['changelog', 'What’s new in Tide.', 'workspace-timeline'],
  ['help', 'Help and guides for Tide.', 'client-board'],
];

test('share cards', async ({ browser }) => {
  const root = path.join(__dirname, '..');
  const data = async (file: string, type: string) => `data:${type};base64,${(await readFile(path.join(root, file))).toString('base64')}`;
  const font = await data('app/fonts/schibsted-grotesk-latin.woff2', 'font/woff2');
  const mono = await data('app/fonts/geist-mono-latin.woff2', 'font/woff2');
  const icon = await data('app/icon.svg', 'image/svg+xml');
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await mkdir(path.join(root, 'public/og'), { recursive: true });
  for (const [file, headline, shot] of CARDS) {
    const picture = shot
      ? `<img class="shot" src="${await data(`public/marketing/${shot}.webp`, 'image/webp')}">`
      : `<div class="shot chat"><p>Set up Discovery, Design and Build milestones, and put the matching tasks in each.</p>
          <ul><li>manage_milestones</li><li>list_tasks</li><li>bulk_update_tasks</li></ul></div>`;
    await page.setContent(`<style>
      @font-face { font-family: Display; src: url(${font}); font-weight: 400 900 }
      @font-face { font-family: Mono; src: url(${mono}) }
      * { margin: 0; box-sizing: border-box }
      body { width: 1200px; height: 630px; overflow: hidden; position: relative; background: #eceffa; color: #0b0b0f; font-family: Display }
      .brand { position: absolute; left: 64px; top: 60px; display: flex; align-items: center; gap: 14px; font-size: 44px; font-weight: 800; letter-spacing: -.04em; line-height: 1 }
      .brand img { width: 56px }
      h1 { position: absolute; left: 64px; bottom: 60px; width: 500px; font-size: 68px; font-weight: 700; line-height: 1.04; letter-spacing: -.035em; text-wrap: balance }
      .shot { position: absolute; left: 610px; top: 60px; height: 660px; border-radius: 18px; border: 1px solid #d5d9ea; background: #fff; box-shadow: 0 30px 70px -24px rgb(30 40 110 / .4) }
      .chat { width: 700px; padding: 48px 160px 0 44px; font-size: 34px; font-weight: 600; line-height: 1.3; letter-spacing: -.01em }
      .chat ul { list-style: none; padding: 0; margin-top: 36px; font: 26px Mono; letter-spacing: 0 }
      .chat li { margin-top: 14px; padding: 12px 18px; border-radius: 10px; background: #eceffa; color: #2a3bbf; width: fit-content }
    </style><div class="brand"><img src="${icon}">tide</div><h1>${headline}</h1>${picture}`);
    await page.evaluate(() => document.fonts.ready);
    await sharp(await page.screenshot()).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(root, `public/og/${file}.jpg`));
  }
});
