import { createHash, randomBytes } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';
import { testDb } from './helpers/db';

// Nothing listens here: the tests answer for the app themselves.
const APP_URL = 'http://localhost:9/callback';

const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

async function registerApp(request: APIRequestContext, name: string) {
  const res = await request.post('/api/auth/mcp/register', {
    data: { client_name: name, redirect_uris: [APP_URL], token_endpoint_auth_method: 'none' },
  });
  expect(res.ok(), await res.text()).toBe(true);
  return (await res.json()).client_id as string;
}

function authorizeRequest(clientId: string, extra: Record<string, string> = {}) {
  const verifier = randomBytes(32).toString('base64url');
  const query = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: APP_URL,
    scope: 'openid offline_access',
    state: 'state-1',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    ...extra,
  });
  return { verifier, url: `/api/auth/mcp/authorize?${query}` };
}

/** Stands in for the app: answers its address, and remembers what it was sent. */
async function listenAsApp(page: Page) {
  const received: URL[] = [];
  await page.route(`${APP_URL}**`, (route) => {
    received.push(new URL(route.request().url()));
    return route.fulfill({ contentType: 'text/html', body: '<h1>Back in the app</h1>' });
  });
  return received;
}

const exchange = (request: APIRequestContext, clientId: string, code: string, verifier: string) =>
  request.post('/api/auth/mcp/token', {
    form: {
      grant_type: 'authorization_code',
      client_id: clientId,
      code,
      redirect_uri: APP_URL,
      code_verifier: verifier,
    },
  });

const heading = (page: Page, name: string) =>
  page.getByRole('heading', { name: `Allow “${name}” to use your Tide account?` });

async function logIn(page: Page, email: string) {
  // The form only works once the page's scripts have run; typing before that is lost.
  await page.waitForLoadState('networkidle');
  await page.getByPlaceholder('Enter your email').fill(email);
  await page.getByPlaceholder('Enter your password').fill('password123');
  await page.getByRole('button', { name: 'Login' }).click();
}

test('connecting an app asks first, and only Allow gives it access', async ({ page, request }) => {
  const s = stamp();
  const name = `Test Agent ${s}`;
  const received = await listenAsApp(page);
  const clientId = await registerApp(request, name);
  await registerAndLogin(page, `connect+${s}@example.com`, 'Connie Connect');

  const { url, verifier } = authorizeRequest(clientId);
  await page.goto(url);
  await expect(heading(page, name)).toBeVisible();
  await expect(page.getByText(`connect+${s}@example.com`)).toBeVisible();
  await expect(page.getByText('localhost:9', { exact: true })).toBeVisible();
  expect(received).toHaveLength(0);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(axe.violations).toEqual([]);

  // The code in the page's address is worth nothing before Allow...
  const consentCode = new URL(page.url()).searchParams.get('consent_code')!;
  const early = await exchange(request, clientId, consentCode, verifier);
  expect(early.status()).toBe(400);
  expect((await early.json()).error).toBe('invalid_grant');
  // ...nor through Better Auth's own endpoint, which wouldn't check who answers.
  const direct = await page.request.post('/api/auth/oauth2/consent', {
    data: { accept: true, consent_code: consentCode },
    headers: { origin: new URL(page.url()).origin },
  });
  expect(direct.status()).toBe(404);

  // The same request, open in a second tab.
  const secondTab = await page.context().newPage();
  await secondTab.goto(page.url());
  await secondTab.waitForLoadState('networkidle');

  await page.getByRole('button', { name: 'Allow' }).click();
  await expect(page.getByRole('heading', { name: 'Back in the app' })).toBeVisible();
  expect(received).toHaveLength(1);

  await secondTab.getByRole('button', { name: 'Allow' }).click();
  await expect(secondTab.getByText('This request has expired or was already answered.')).toBeVisible();
  await expect(secondTab.getByRole('button', { name: 'Allow' })).toHaveCount(0);
  await secondTab.close();
  const sql = await testDb();
  const consents = await sql`select consent_given from oauth_consent where client_id = ${clientId}`;
  expect(consents).toEqual([{ consent_given: true }]);

  expect(received[0].searchParams.get('state')).toBe('state-1');
  const code = received[0].searchParams.get('code')!;
  expect(code).not.toBe(consentCode);

  const tokenRes = await exchange(request, clientId, code, verifier);
  expect(tokenRes.ok(), await tokenRes.text()).toBe(true);
  const { access_token: token } = await tokenRes.json();
  const tools = await request.post('/api/mcp', {
    headers: { authorization: `Bearer ${token}`, accept: 'application/json, text/event-stream' },
    data: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
  });
  expect(tools.ok(), await tools.text()).toBe(true);
  expect(await tools.text()).toContain('list_projects');

  // A code works once, and so does the page.
  expect((await exchange(request, clientId, code, verifier)).ok()).toBe(false);
  await page.goto(`/connect-app?consent_code=${consentCode}`);
  await expect(page.getByRole('heading', { name: 'This request can’t be used' })).toBeVisible();
});

test('an app can’t skip the question, and Cancel connects nothing', async ({ page, request }) => {
  const s = stamp();
  const name = `Pushy Agent ${s}`;
  const received = await listenAsApp(page);
  const clientId = await registerApp(request, name);
  await registerAndLogin(page, `pushy+${s}@example.com`, 'Pia Push');

  for (const prompt of ['none', 'login', 'consent login']) {
    await page.goto(authorizeRequest(clientId, { prompt }).url);
    await expect(heading(page, name)).toBeVisible();
  }
  await page.goto(`${authorizeRequest(clientId).url}&prompt=none&prompt=none`);
  await expect(heading(page, name)).toBeVisible();
  expect(received).toHaveLength(0);

  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'Back in the app' })).toBeVisible();
  expect(received).toHaveLength(1);
  expect(received[0].searchParams.get('error')).toBe('access_denied');
  expect(received[0].searchParams.get('state')).toBe('state-1');
  expect(received[0].searchParams.has('code')).toBe(false);
});

test('someone logged out logs in first, and only they can answer', async ({ page, browser, request }) => {
  const s = stamp();
  const name = `Login Agent ${s}`;
  await listenAsApp(page);
  const clientId = await registerApp(request, name);
  await registerAndLogin(page, `first+${s}@example.com`, 'First Person');
  await page.context().clearCookies();

  await page.goto(authorizeRequest(clientId).url);
  await expect(page).toHaveURL(/\/login\?/);
  await logIn(page, `first+${s}@example.com`);
  await expect(heading(page, name)).toBeVisible({ timeout: 15000 });
  const consentUrl = page.url();

  // Someone else with the same address can't answer it, or see the app.
  const other = await (await browser.newContext()).newPage();
  await registerAndLogin(other, `second+${s}@example.com`, 'Second Person');
  await other.goto(consentUrl);
  await expect(other.getByRole('heading', { name: 'This request can’t be used' })).toBeVisible();
  await expect(other.getByText(name)).toHaveCount(0);
  await other.context().close();

  // Switching account starts the same request again for the next person.
  await page.getByRole('button', { name: 'Switch account' }).click();
  await expect(page).toHaveURL(/\/login\?callbackURL=/);
  await logIn(page, `second+${s}@example.com`);
  await expect(heading(page, name)).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(`second+${s}@example.com`)).toBeVisible();
  await page.getByRole('button', { name: 'Allow' }).click();
  await expect(page.getByRole('heading', { name: 'Back in the app' })).toBeVisible();
});

test('someone new creates an account and is then asked', async ({ page, request }) => {
  const s = stamp();
  const name = `Signup Agent ${s}`;
  const received = await listenAsApp(page);
  const clientId = await registerApp(request, name);
  await page.setExtraHTTPHeaders({ 'x-real-ip': `198.18.77.${1 + Math.floor(Math.random() * 254)}` });

  await page.goto(authorizeRequest(clientId).url);
  await page.waitForLoadState('networkidle');
  await page.getByRole('link', { name: 'Register' }).click();
  await expect(page).toHaveURL(/\/register\?callbackURL=/);
  await page.waitForLoadState('networkidle');
  await page.getByPlaceholder('Enter your email').fill(`signup+${s}@example.com`);
  await page.getByPlaceholder('Enter your name').fill('Newt New');
  await page.getByPlaceholder('Enter your password').fill('password123');
  await page.getByRole('button', { name: /register/i }).click();
  await expect(heading(page, name)).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: 'Allow' }).click();
  await expect(page.getByRole('heading', { name: 'Back in the app' })).toBeVisible();
  expect(received[0].searchParams.has('code')).toBe(true);
});

test('disconnecting an app stops it right away, until it is allowed again', async ({ page, request }) => {
  test.setTimeout(60_000);
  const s = stamp();
  const name = `Listed Agent ${s}`;
  const email = `listed+${s}@example.com`;
  const received = await listenAsApp(page);
  const clientId = await registerApp(request, name);
  await registerAndLogin(page, email, 'Lisa Listed');
  await page.getByPlaceholder('e.g. Tide Corp Design').fill(`Listed ${s}`);
  await page.getByPlaceholder('e.g. tide-corp-design').fill(`listed-${s}`);
  await page.getByRole('button', { name: /create workspace/i }).click();
  await expect(page).toHaveURL(new RegExp(`/workspaces/listed-${s}`), { timeout: 15000 });

  const account = `/workspaces/listed-${s}/account`;
  const card = page.locator('[data-slot="card"]', { hasText: 'Connected apps' });
  await page.goto(account);
  await expect(card.getByText('No apps are connected.')).toBeVisible();

  const allow = async (extra?: Record<string, string>) => {
    const { url, verifier } = authorizeRequest(clientId, extra);
    await page.goto(url);
    await page.getByRole('button', { name: 'Allow' }).click();
    await expect(page.getByRole('heading', { name: 'Back in the app' })).toBeVisible();
    return { code: received.at(-1)!.searchParams.get('code')!, verifier };
  };
  const connect = async (extra?: Record<string, string>) => {
    const { code, verifier } = await allow(extra);
    const res = await exchange(request, clientId, code, verifier);
    expect(res.ok(), await res.text()).toBe(true);
    return (await res.json()) as { access_token: string; refresh_token: string };
  };
  const callTide = async (token: string) =>
    (
      await request.post('/api/mcp', {
        headers: { authorization: `Bearer ${token}`, accept: 'application/json, text/event-stream' },
        data: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
      })
    ).status();
  const renew = (refreshToken: string) =>
    request.post('/api/auth/mcp/token', {
      form: { grant_type: 'refresh_token', client_id: clientId, refresh_token: refreshToken },
    });

  const first = await connect();
  // Renewing leaves the first tokens working: all of them have to go.
  const renewed = await (await renew(first.refresh_token)).json();
  expect(await callTide(first.access_token)).toBe(200);
  expect(await callTide(renewed.access_token)).toBe(200);

  await page.goto(account);
  await page.waitForLoadState('networkidle');
  await expect(card.getByText(name)).toHaveCount(1);
  await card.getByRole('button', { name: `Disconnect ${name}` }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Disconnect' }).click();
  await expect(card.getByText('No apps are connected.')).toBeVisible();
  for (const tokens of [first, renewed]) {
    expect(await callTide(tokens.access_token)).toBe(401);
    expect((await renew(tokens.refresh_token)).ok()).toBe(false);
  }

  // A renewal that finishes just after the disconnect leaves a token behind.
  const sql = await testDb();
  const late = `late-${s}`;
  await sql`insert into oauth_access_token
    (id, access_token, refresh_token, access_token_expires_at, refresh_token_expires_at, client_id, user_id, scopes)
    values (${crypto.randomUUID()}, ${late}, ${`${late}-r`}, now() + interval '1 day', now() + interval '7 days',
      ${clientId}, (select id from "user" where email = ${email}), 'openid offline_access')`;
  expect(await callTide(late)).toBe(401);
  await page.reload();
  await expect(card.getByText('No apps are connected.')).toBeVisible();

  // The late token could renew with offline_access, which would hide the next case.
  await sql`delete from oauth_access_token where access_token = ${late}`;

  // Without offline_access an app can still renew, so it stays listed after its
  // access token expires.
  const again = await connect({ scope: 'openid' });
  expect(await callTide(again.access_token)).toBe(200);
  await sql`update oauth_access_token set access_token_expires_at = now() - interval '1 minute' where client_id = ${clientId}`;
  await page.goto(account);
  await expect(card.getByText(name)).toHaveCount(1);

  // Disconnected in another tab, then allowed again. Disconnect in this old tab
  // still counts, though the app hasn't picked up its new token.
  const oldTab = await page.context().newPage();
  await oldTab.goto(account);
  await oldTab.waitForLoadState('networkidle');
  await sql`delete from oauth_access_token where client_id = ${clientId}`;
  const { code, verifier } = await allow();
  await oldTab.getByRole('button', { name: `Disconnect ${name}` }).click();
  await oldTab.getByRole('alertdialog').getByRole('button', { name: 'Disconnect' }).click();
  await expect(oldTab.getByText('No apps are connected.')).toBeVisible();
  const picked = await (await exchange(request, clientId, code, verifier)).json();
  expect(await callTide(picked.access_token)).toBe(401);
});

test('an app can’t register an address that would run as a script', async ({ request }) => {
  for (const uri of ['javascript:alert(1)', 'data:text/html,hi', `${APP_URL},javascript:alert(1)`]) {
    const res = await request.post('/api/auth/mcp/register', {
      data: { client_name: 'Bad', redirect_uris: [uri], token_endpoint_auth_method: 'none' },
    });
    expect(res.status(), uri).toBe(400);
  }
});
