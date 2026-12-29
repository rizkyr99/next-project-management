import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { chain } from '../helpers/db-mock';

const { mockSelect, mockInsert, mockUpdate, mockDelete, mockGetMcpSession, mockRateLimit } =
  vi.hoisted(() => ({
    mockSelect: vi.fn(),
    mockInsert: vi.fn(),
    mockUpdate: vi.fn(),
    mockDelete: vi.fn(),
    mockGetMcpSession: vi.fn(),
    mockRateLimit: vi.fn(),
  }));

vi.mock('@/db/drizzle', () => ({
  db: {
    select: mockSelect,
    insert: mockInsert,
    update: mockUpdate,
    delete: mockDelete,
  },
}));

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getMcpSession: mockGetMcpSession,
    },
  },
}));

vi.mock('@/lib/rate-limit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/rate-limit')>();
  return {
    ...actual,
    rateLimit: mockRateLimit,
    enforceRateLimit: vi.fn().mockResolvedValue(undefined),
  };
});

import { DELETE, GET, OPTIONS, POST } from '@/app/api/mcp/route';
import { requireTaskAccessForUser } from '@/features/mcp/authz';
import { isValidStartDate, parseDueDateInput } from '@/features/mcp/server';
import { AuthzError } from '@/lib/authz';

const validUser = {
  id: 'user-1',
  name: 'Rizky',
  email: 'rizky@rakit.works',
  image: null,
};

const validOAuthSession = {
  accessToken: 'tok_valid',
  refreshToken: 'ref_valid',
  accessTokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
  refreshTokenExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  clientId: 'client-1',
  userId: 'user-1',
  scopes: 'openid profile email',
};

function mcpPostRequest(body: unknown, headers: Record<string, string> = {}) {
  return new Request('https://tide.example.com/api/mcp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.BETTER_AUTH_URL = 'https://tide.example.com';
  mockRateLimit.mockResolvedValue({ success: true, remaining: 119, resetAt: Date.now() + 60_000 });
  mockGetMcpSession.mockResolvedValue(validOAuthSession);
});

describe('MCP route authentication & HTTP semantics', () => {
  it('answers CORS preflight on OPTIONS', async () => {
    const res = OPTIONS();
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('access-control-allow-methods')).toContain('POST');
  });

  it('returns 401 with RFC 9728 WWW-Authenticate when Bearer token is missing', async () => {
    const res = await POST(
      mcpPostRequest({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
    );
    expect(res.status).toBe(401);
    expect(res.headers.get('www-authenticate')).toBe(
      'Bearer resource_metadata="https://tide.example.com/.well-known/oauth-protected-resource/api/mcp"',
    );
    expect(mockGetMcpSession).not.toHaveBeenCalled();
  });

  it('rejects expired OAuth access tokens with 401', async () => {
    mockGetMcpSession.mockResolvedValueOnce({
      ...validOAuthSession,
      accessTokenExpiresAt: new Date(Date.now() - 1_000),
    });

    const res = await POST(
      mcpPostRequest(
        { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
        { Authorization: 'Bearer tok_expired' },
      ),
    );
    expect(res.status).toBe(401);
  });

  it('rejects valid token if the user no longer exists', async () => {
    mockSelect.mockReturnValueOnce(chain([]));
    const res = await POST(
      mcpPostRequest(
        { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
        { Authorization: 'Bearer tok_valid' },
      ),
    );
    expect(res.status).toBe(401);
  });

  it('returns 401 on unauthenticated GET/DELETE and 405 when authenticated', async () => {
    const unauthGet = await GET(new Request('https://tide.example.com/api/mcp', { method: 'GET' }));
    expect(unauthGet.status).toBe(401);

    mockSelect.mockReturnValueOnce(chain([validUser]));
    const authGet = await GET(
      new Request('https://tide.example.com/api/mcp', {
        method: 'GET',
        headers: { Authorization: 'Bearer tok_valid' },
      }),
    );
    expect(authGet.status).toBe(405);
    expect(authGet.headers.get('allow')).toBe('POST, OPTIONS');

    mockSelect.mockReturnValueOnce(chain([validUser]));
    const authDelete = await DELETE(
      new Request('https://tide.example.com/api/mcp', {
        method: 'DELETE',
        headers: { Authorization: 'Bearer tok_valid' },
      }),
    );
    expect(authDelete.status).toBe(405);
  });

  it('returns 429 when rate limited', async () => {
    mockSelect.mockReturnValueOnce(chain([validUser]));
    mockRateLimit.mockResolvedValueOnce({
      success: false,
      remaining: 0,
      resetAt: Date.now() + 30_000,
    });

    const res = await POST(
      mcpPostRequest(
        { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
        { Authorization: 'Bearer tok_valid' },
      ),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBeTruthy();
  });
});

describe('MCP protocol tool discovery & execution', () => {
  it('handles initialize and lists all 12 Tide tools', async () => {
    mockSelect.mockReturnValueOnce(chain([validUser]));
    const initRes = await POST(
      mcpPostRequest(
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-03-26',
            capabilities: {},
            clientInfo: { name: 'vitest', version: '1.0.0' },
          },
        },
        { Authorization: 'Bearer tok_valid' },
      ),
    );
    expect(initRes.status).toBe(200);
    const initJson = await initRes.json();
    expect(initJson.result.serverInfo).toEqual({ name: 'tide', version: '1.0.0' });

    mockSelect.mockReturnValueOnce(chain([validUser]));
    const listRes = await POST(
      mcpPostRequest(
        { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
        { Authorization: 'Bearer tok_valid' },
      ),
    );
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    const names = listJson.result.tools.map((t: { name: string }) => t.name).sort();
    expect(names).toEqual([
      'add_comment',
      'bulk_create_tasks',
      'create_task',
      'get_project',
      'get_task',
      'list_projects',
      'list_tasks',
      'list_workspaces',
      'manage_checklist',
      'my_tasks',
      'search',
      'update_task',
    ]);
  });

  it('executes list_workspaces scoped to the authenticated user', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(
        chain([
          {
            id: 'ws-1',
            name: 'Rakit Works',
            slug: 'rakit-works',
            description: null,
            role: 'owner',
            createdAt: new Date('2026-12-01T00:00:00Z'),
          },
        ]),
      );

    const res = await POST(
      mcpPostRequest(
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'list_workspaces', arguments: {} },
        },
        { Authorization: 'Bearer tok_valid' },
      ),
    );

    expect(res.status).toBe(200);
    const payload = await res.json();
    expect(payload.result.isError).not.toBe(true);
    const parsed = JSON.parse(payload.result.content[0].text);
    expect(parsed.workspaces).toHaveLength(1);
    expect(parsed.workspaces[0].slug).toBe('rakit-works');
  });
});

describe('MCP authz & date helpers', () => {
  it('hides internal tasks from guests even when project is shared', async () => {
    mockSelect.mockReturnValueOnce(
      chain([
        {
          taskId: 'task-1',
          taskTitle: 'Internal Secret',
          taskDescription: null,
          taskPriority: 'high',
          taskStartDate: null,
          taskDueDate: null,
          taskDueHasTime: false,
          taskOrder: 0,
          statusId: 'st-1',
          internal: true,
          projectId: 'proj-1',
          workspaceId: 'ws-1',
          workspaceSlug: 'acme',
          role: 'guest',
          shared: 'proj-1',
        },
      ]),
    );

    await expect(
      requireTaskAccessForUser('guest-1', 'task-1', { allowGuests: true }),
    ).rejects.toBeInstanceOf(AuthzError);
  });

  it('parses YYYY-MM-DD dates at noon UTC and validates calendar days', () => {
    const dayOnly = parseDueDateInput('2026-12-25');
    expect(dayOnly?.dueHasTime).toBe(false);
    expect(dayOnly?.dayKey).toBe('2026-12-25');
    expect(dayOnly?.dueDate.toISOString()).toBe('2026-12-25T12:00:00.000Z');

    const withTime = parseDueDateInput('2026-12-25T09:30:00.000Z');
    expect(withTime?.dueHasTime).toBe(true);
    expect(withTime?.dayKey).toBe('2026-12-25');

    expect(parseDueDateInput('2026-02-30')).toBeNull();
    expect(isValidStartDate('2026-12-25')).toBe(true);
    expect(isValidStartDate('2026-02-30')).toBe(false);
  });
});

async function callTool(name: string, args: Record<string, unknown>) {
  const res = await POST(
    mcpPostRequest(
      { jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name, arguments: args } },
      { Authorization: 'Bearer tok_valid' },
    ),
  );
  expect(res.status).toBe(200);
  const payload = await res.json();
  const text: string = payload.result.content[0].text;
  return { isError: payload.result.isError === true, text, json: () => JSON.parse(text) };
}

const taskAccessRow = (overrides: Record<string, unknown> = {}) => ({
  taskId: '11111111-1111-4111-8111-111111111111',
  taskNumber: 12,
  taskTitle: 'Fix footer',
  taskDescription: null,
  taskPriority: 'high',
  taskStartDate: null,
  taskDueDate: null,
  taskDueHasTime: false,
  taskOrder: 0,
  statusId: 'st-1',
  internal: false,
  projectId: 'proj-1',
  projectKey: 'NP',
  workspaceId: 'ws-1',
  workspaceSlug: 'acme',
  role: 'member',
  shared: null,
  ...overrides,
});

describe('get_task by identifier', () => {
  it('resolves "np-12" to the task and returns its details', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([{ taskId: '11111111-1111-4111-8111-111111111111', workspaceSlug: 'acme' }]))
      .mockReturnValueOnce(chain([taskAccessRow()])) // access check while resolving
      .mockReturnValueOnce(chain([taskAccessRow()])) // access check for the details
      .mockReturnValueOnce(chain([{ id: 'st-1', name: 'In progress' }]))
      .mockReturnValueOnce(chain([]))
      .mockReturnValueOnce(chain([]))
      .mockReturnValueOnce(chain([]))
      .mockReturnValueOnce(chain([]));

    const result = await callTool('get_task', { identifier: 'np-12' });
    expect(result.isError).toBe(false);
    expect(result.json().task).toMatchObject({ identifier: 'NP-12', title: 'Fix footer', statusName: 'In progress' });
  });

  it('asks for a workspace when the identifier exists in several', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(
        chain([
          { taskId: 't-a', workspaceSlug: 'acme' },
          { taskId: 't-b', workspaceSlug: 'globex' },
        ]),
      )
      .mockReturnValueOnce(chain([taskAccessRow({ taskId: 't-a' })]))
      .mockReturnValueOnce(chain([taskAccessRow({ taskId: 't-b', workspaceSlug: 'globex' })]));

    const result = await callTool('get_task', { identifier: 'NP-12' });
    expect(result.isError).toBe(true);
    expect(result.text).toContain('acme, globex');
  });

  it("doesn't reveal a task the user can't open", async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([{ taskId: 't-a', workspaceSlug: 'acme' }]))
      .mockReturnValueOnce(chain([taskAccessRow({ taskId: 't-a', role: 'guest', shared: 'proj-1', internal: true })]));

    const result = await callTool('get_task', { identifier: 'NP-12' });
    expect(result.isError).toBe(true);
    expect(result.text).toBe('No task NP-12 found.');
  });

  it('needs exactly one of taskId or identifier', async () => {
    mockSelect.mockReturnValueOnce(chain([validUser]));
    const result = await callTool('get_task', {});
    expect(result.isError).toBe(true);
    expect(result.text).toBe('Provide exactly one of taskId or identifier.');
  });
});

describe('my_tasks', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-29T20:00:00Z')); // 30 Dec 03:00 in Jakarta
    mockGetMcpSession.mockResolvedValue({
      ...validOAuthSession,
      accessTokenExpiresAt: new Date('2026-12-29T21:00:00Z'),
    });
  });
  afterEach(() => vi.useRealTimers());

  const row = (title: string, dueDate: string | null, overrides: Record<string, unknown> = {}) => ({
    id: `id-${title}`,
    number: 1,
    title,
    priority: 'medium',
    statusName: 'To do',
    startDate: null,
    dueDate: dueDate ? new Date(dueDate) : null,
    dueHasTime: false,
    internal: false,
    done: false,
    projectId: 'proj-1',
    projectKey: 'NP',
    projectName: 'Website',
    workspaceSlug: 'acme',
    ...overrides,
  });

  it("groups by the caller's calendar day and sorts overdue first", async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(
        chain([
          row('Later', '2027-02-01T12:00:00Z'),
          row('Undated', null),
          row('Yesterday in Jakarta', '2026-12-29T12:00:00Z'),
          row('Today', '2026-12-30T12:00:00Z'),
        ]),
      );

    const result = await callTool('my_tasks', { timeZone: 'Asia/Jakarta' });
    expect(result.isError).toBe(false);
    const body = result.json();
    expect(body.tasks.map((t: { title: string; dueGroup: string }) => `${t.dueGroup}:${t.title}`)).toEqual([
      'overdue:Yesterday in Jakarta',
      'today:Today',
      'later:Later',
      'none:Undated',
    ]);
    expect(body.tasks[0]).toMatchObject({ identifier: 'NP-1', project: { id: 'proj-1', name: 'Website' } });
    expect(body.truncated).toBe(false);
  });

  it('filters by due group and caps the list', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(
        chain([
          row('A', '2026-12-01T12:00:00Z'),
          row('B', '2026-12-02T12:00:00Z'),
          row('C', '2027-03-01T12:00:00Z'),
        ]),
      );

    const body = (await callTool('my_tasks', { dueGroups: ['overdue'], limit: 1 })).json();
    expect(body.tasks.map((t: { title: string }) => t.title)).toEqual(['A']);
    expect(body).toMatchObject({ count: 1, truncated: true });
  });

  it('rejects an unknown time zone', async () => {
    mockSelect.mockReturnValueOnce(chain([validUser]));
    const result = await callTool('my_tasks', { timeZone: 'Mars/Olympus' });
    expect(result.isError).toBe(true);
    expect(result.text).toContain('Unknown time zone');
  });
});

describe('search', () => {
  it('searches every workspace the user belongs to', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(
        chain([
          { id: 'ws-1', slug: 'acme', role: 'owner' },
          { id: 'ws-2', slug: 'globex', role: 'guest' },
        ]),
      )
      // acme: visible projects, then tasks, project matches, comments
      .mockReturnValueOnce(chain([{ id: 'proj-1', name: 'Website', key: 'WEB' }]))
      .mockReturnValueOnce(chain([{ id: 't-1', number: 3, title: 'Fix footer', projectId: 'proj-1', statusName: 'To do' }]))
      .mockReturnValueOnce(chain([]))
      .mockReturnValueOnce(
        chain([{ id: 'c-1', body: 'footer is broken', taskId: 't-1', taskTitle: 'Fix footer', projectId: 'proj-1' }]),
      )
      // globex: nothing shared with this guest
      .mockReturnValueOnce(chain([]));

    const result = await callTool('search', { query: 'footer' });
    expect(result.isError).toBe(false);
    const body = result.json();
    expect(body.tasks).toEqual([
      {
        id: 't-1',
        identifier: 'WEB-3',
        title: 'Fix footer',
        statusName: 'To do',
        project: { id: 'proj-1', name: 'Website' },
        workspaceSlug: 'acme',
      },
    ]);
    expect(body.comments[0]).toMatchObject({ excerpt: 'footer is broken', taskId: 't-1', workspaceSlug: 'acme' });
    expect(body.projects).toEqual([]);
  });

  it('needs at least two characters', async () => {
    mockSelect.mockReturnValueOnce(chain([validUser]));
    const result = await callTool('search', { query: 'f' });
    expect(result.isError).toBe(true);
  });
});
