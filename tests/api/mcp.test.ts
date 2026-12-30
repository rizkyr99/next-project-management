import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { chain } from '../helpers/db-mock';

const { mockSelect, mockInsert, mockUpdate, mockDelete, mockBatch, mockGetMcpSession, mockRateLimit } =
  vi.hoisted(() => ({
    mockSelect: vi.fn(),
    mockBatch: vi.fn(),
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
    batch: mockBatch,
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

const { mockPlanGate } = vi.hoisted(() => ({ mockPlanGate: vi.fn() }));
vi.mock('@/lib/subscription', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/subscription')>()),
  planGateProblem: mockPlanGate,
}));

import { DELETE, GET, OPTIONS, POST } from '@/app/api/mcp/route';
import { PLAN_GATE_MESSAGES } from '@/lib/plans';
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
  mockPlanGate.mockResolvedValue(null);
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
  it('handles initialize and lists all 24 Tide tools', async () => {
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
      'bulk_update_tasks',
      'complete_task',
      'create_project',
      'create_task',
      'delete_task',
      'get_project',
      'get_task',
      'list_activity',
      'list_members',
      'list_projects',
      'list_tasks',
      'list_templates',
      'list_workspaces',
      'manage_checklist',
      'manage_columns',
      'manage_labels',
      'manage_milestones',
      'move_task',
      'my_tasks',
      'search',
      'update_project',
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
      );

    const result = await callTool('get_task', { identifier: 'NP-12' });
    expect(result.isError).toBe(true);
    expect(result.text).toContain('acme, globex');
  });

  it("doesn't reveal a task the user can't open (filtered out in SQL)", async () => {
    mockSelect.mockReturnValueOnce(chain([validUser])).mockReturnValueOnce(chain([]));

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

describe('task lifecycle tools', () => {
  beforeEach(() => {
    mockInsert.mockReturnValue(chain([]));
    mockUpdate.mockReturnValue(chain([]));
    mockDelete.mockReturnValue(chain([]));
  });

  const columns = [
    { id: 'st-1', name: 'To Do', isDefault: true },
    { id: 'st-2', name: 'In Progress', isDefault: false },
    { id: 'st-3', name: 'Done', isDefault: false },
  ];

  it('complete_task moves a task found by identifier into the last column', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([{ taskId: '11111111-1111-4111-8111-111111111111', workspaceSlug: 'acme' }]))
      .mockReturnValueOnce(chain([taskAccessRow()]))
      .mockReturnValueOnce(chain(columns))
      .mockReturnValueOnce(chain([{ maxOrder: 4 }]));

    const result = await callTool('complete_task', { identifier: 'NP-12' });
    expect(result.isError).toBe(false);
    expect(result.json()).toEqual({ identifier: 'NP-12', changed: true, status: { id: 'st-3', name: 'Done' } });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  it('complete_task leaves a task that is already done alone', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([taskAccessRow({ statusId: 'st-3' })]))
      .mockReturnValueOnce(chain(columns));

    const result = await callTool('complete_task', { taskId: '11111111-1111-4111-8111-111111111111' });
    expect(result.json()).toMatchObject({ changed: false });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('complete_task with reopen moves a done task to the default column', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([taskAccessRow({ statusId: 'st-3' })]))
      .mockReturnValueOnce(chain(columns))
      .mockReturnValueOnce(chain([{ maxOrder: null }]));

    const result = await callTool('complete_task', { taskId: '11111111-1111-4111-8111-111111111111', reopen: true });
    expect(result.json()).toMatchObject({ changed: true, status: { id: 'st-1', name: 'To Do' } });
  });

  it("delete_task refuses a client guest", async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([taskAccessRow({ role: 'guest', shared: 'proj-1' })]));

    const result = await callTool('delete_task', { taskId: '11111111-1111-4111-8111-111111111111' });
    expect(result.isError).toBe(true);
    expect(result.text).toBe('Not found or insufficient permissions.');
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('delete_task deletes and records the activity', async () => {
    mockSelect.mockReturnValueOnce(chain([validUser])).mockReturnValueOnce(chain([taskAccessRow()]));

    const result = await callTool('delete_task', { taskId: '11111111-1111-4111-8111-111111111111' });
    expect(result.json()).toEqual({ deleted: true, identifier: 'NP-12', title: 'Fix footer' });
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(mockInsert).toHaveBeenCalledTimes(1);
  });

  it("update_task rejects a label from another workspace before writing", async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([taskAccessRow()]))
      .mockReturnValueOnce(chain([])); // label lookup finds nothing in this workspace

    const result = await callTool('update_task', {
      taskId: '11111111-1111-4111-8111-111111111111',
      labelIds: ['22222222-2222-4222-8222-222222222222'],
    });
    expect(result.isError).toBe(true);
    expect(result.text).toBe('Unknown label for this workspace.');
    expect(mockDelete).not.toHaveBeenCalled();
  });
});

describe('workspace tools', () => {
  beforeEach(() => {
    mockInsert.mockReturnValue(chain([]));
    mockDelete.mockReturnValue(chain([]));
  });

  const wsRow = (role = 'member') => ({ id: 'ws-1', slug: 'acme', name: 'Acme', role });

  it('manage_labels delete needs an owner or admin', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([{ workspaceId: 'ws-1' }]))
      .mockReturnValueOnce(chain([wsRow('member')]));

    const result = await callTool('manage_labels', {
      action: 'delete',
      labelId: '22222222-2222-4222-8222-222222222222',
    });
    expect(result.isError).toBe(true);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('manage_labels create stops at the workspace limit', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([wsRow()]))
      .mockReturnValueOnce(chain([{ n: 50 }]));

    const result = await callTool('manage_labels', { action: 'create', workspaceSlug: 'acme', name: 'Bug' });
    expect(result.isError).toBe(true);
    expect(result.text).toContain('up to 50 labels');
  });

  it('list_activity needs a scope', async () => {
    mockSelect.mockReturnValueOnce(chain([validUser]));
    const result = await callTool('list_activity', {});
    expect(result.isError).toBe(true);
    expect(result.text).toContain('Provide a task');
  });

  it('list_activity pages with nextCursor', async () => {
    const entry = (i: number) => ({
      id: `a-${i}`,
      action: 'task.created',
      metadata: { taskTitle: `T${i}` },
      createdAt: new Date(`2026-12-2${9 - i}T10:00:00Z`),
      taskId: null,
      projectId: 'proj-1',
      actorId: 'user-1',
      actorName: 'Rizky',
    });
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([wsRow()]))
      .mockReturnValueOnce(chain([entry(0), entry(1), entry(2)]));

    const body = (await callTool('list_activity', { workspaceSlug: 'acme', limit: 2 })).json();
    expect(body.count).toBe(2);
    expect(body.nextCursor).toBe('2026-12-28T10:00:00.000Z');
  });

  it("create_project refuses a client guest", async () => {
    mockSelect.mockReturnValueOnce(chain([validUser])).mockReturnValueOnce(chain([wsRow('guest')]));
    const result = await callTool('create_project', { workspaceSlug: 'acme', name: 'Website' });
    expect(result.isError).toBe(true);
    expect(mockBatch).not.toHaveBeenCalled();
  });

  it('create_project writes the project and its columns in one batch', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([wsRow()]))
      .mockReturnValueOnce(chain([{ key: 'WEB' }])); // existing keys
    mockBatch.mockResolvedValueOnce([
      [{ id: 'proj-new', name: 'Website', key: 'WE', description: null, shareToken: 'secret' }],
      [],
    ]);
    mockSelect
      .mockReturnValueOnce(chain([{ id: 'st-1', name: 'To Do', order: 1, isDefault: true }]))
      .mockReturnValueOnce(chain([{ tasks: 0 }]));

    const result = await callTool('create_project', { workspaceSlug: 'acme', name: 'Website' });
    expect(result.isError).toBe(false);
    expect(result.json().project).toEqual({ id: 'proj-new', name: 'Website', key: 'WE', description: null });
    expect(result.text).not.toContain('secret');
    expect(mockBatch).toHaveBeenCalledTimes(1);
  });

  it('list_members lists the projects shared with each guest', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([wsRow('owner')]))
      .mockReturnValueOnce(
        chain([
          { userId: 'user-1', name: 'Rizky', email: 'r@example.com', role: 'owner', joinedAt: new Date() },
          { userId: 'guest-1', name: 'Client', email: 'c@example.com', role: 'guest', joinedAt: new Date() },
        ]),
      )
      .mockReturnValueOnce(chain([{ userId: 'guest-1', projectId: 'proj-1', projectName: 'Website' }]));

    const body = (await callTool('list_members', { workspaceSlug: 'acme' })).json();
    expect(body.members[0].sharedProjects).toBeUndefined();
    expect(body.members[1].sharedProjects).toEqual([{ id: 'proj-1', name: 'Website' }]);
  });
});

describe('project setup and bulk tools', () => {
  const P = '11111111-1111-4111-8111-111111111111';
  const S1 = '22222222-2222-4222-8222-222222222222';
  const S2 = '33333333-3333-4333-8333-333333333333';
  const projectRow = (overrides: Record<string, unknown> = {}) => ({
    projectId: P,
    projectKey: 'NP',
    projectName: 'Website',
    projectDescription: null,
    projectStatus: null,
    projectClientName: null,
    projectDeadline: null,
    projectArchivedAt: null,
    workspaceId: 'ws-1',
    workspaceSlug: 'acme',
    role: 'member',
    shared: null,
    ...overrides,
  });

  beforeEach(() => {
    mockInsert.mockReturnValue(chain([]));
    mockUpdate.mockReturnValue(chain([{ id: P }]));
    mockDelete.mockReturnValue(chain([]));
    mockBatch.mockResolvedValue([]);
  });

  /** Selects after the queued ones: the row lock and in-batch checks, built but not awaited alone. */
  const batchSelects = () => mockSelect.mockReturnValue(chain([]));

  it('update_project renames and archives, recording both', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([projectRow()]))
      .mockReturnValueOnce(chain([{ id: P, name: 'Site', archivedAt: new Date() }]));

    const result = await callTool('update_project', { projectId: P, name: 'Site', archived: true });
    expect(result.isError).toBe(false);
    expect(mockUpdate).toHaveBeenCalledTimes(2);
    expect(mockInsert).toHaveBeenCalledTimes(2); // project.updated + project.archived
  });

  it('update_project needs a change', async () => {
    mockSelect.mockReturnValueOnce(chain([validUser])).mockReturnValueOnce(chain([projectRow()]));
    const result = await callTool('update_project', { projectId: P });
    expect(result.text).toBe('Provide at least one field to update.');
  });

  it('update_project refuses a client guest', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([projectRow({ role: 'guest', shared: P })]));
    const result = await callTool('update_project', { projectId: P, archived: true });
    expect(result.isError).toBe(true);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("manage_columns won't delete a column with tasks without moveTasksTo", async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([{ id: S1, isDefault: false, projectId: P }]))
      .mockReturnValueOnce(chain([projectRow()]))
      .mockReturnValueOnce(chain([{ id: S1 }, { id: S2 }])) // columns
      .mockReturnValueOnce(chain([{ id: 't-1' }])); // tasks in the column

    const result = await callTool('manage_columns', { action: 'delete', statusId: S1 });
    expect(result.isError).toBe(true);
    expect(result.text).toBe("Choose a column to move this column's tasks to.");
    expect(mockBatch).not.toHaveBeenCalled();
  });

  it('manage_columns add needs projectId', async () => {
    mockSelect.mockReturnValueOnce(chain([validUser]));
    const result = await callTool('manage_columns', { action: 'add', name: 'Review' });
    expect(result.text).toBe('action="add" requires projectId.');
  });

  it('list_templates includes the built-in templates', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([{ id: 'ws-1', slug: 'acme', name: 'Acme', role: 'member' }]))
      .mockReturnValueOnce(chain([]));
    const body = (await callTool('list_templates', { workspaceSlug: 'acme' })).json();
    expect(body.builtin.map((t: { id: string }) => t.id)).toContain('builtin:website');
    expect(body.saved).toEqual([]);
  });

  it('move_task refuses the same project', async () => {
    mockSelect.mockReturnValueOnce(chain([validUser])).mockReturnValueOnce(chain([taskAccessRow({ projectId: P })]));
    const result = await callTool('move_task', { taskId: '11111111-1111-4111-8111-111111111111', targetProjectId: P });
    expect(result.text).toBe('The task is already in that project.');
  });

  it('bulk_update_tasks needs exactly one way to pick tasks', async () => {
    mockSelect.mockReturnValueOnce(chain([validUser]));
    const result = await callTool('bulk_update_tasks', { projectId: P, priority: 'high' });
    expect(result.text).toBe('Provide exactly one of taskIds, identifiers, or fromStatusId.');
  });

  it("bulk_update_tasks rejects another project's identifier", async () => {
    mockSelect.mockReturnValueOnce(chain([validUser])).mockReturnValueOnce(chain([projectRow()]));
    const result = await callTool('bulk_update_tasks', { projectId: P, identifiers: ['NP-1', 'WEB-2'], priority: 'high' });
    expect(result.isError).toBe(true);
    expect(result.text).toContain('"WEB-2"');
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('bulk_update_tasks stops when some tasks are missing', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([projectRow()]))
      .mockReturnValueOnce(chain([{ id: 't-1', number: 1, title: 'A', statusId: S1, startDate: null }]));
    const result = await callTool('bulk_update_tasks', { projectId: P, identifiers: ['NP-1', 'NP-2'], priority: 'high' });
    expect(result.text).toBe('Found 1 of 2 tasks in this project. Check the IDs.');
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('bulk_update_tasks moves a column and logs only tasks that changed column', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([projectRow()]))
      .mockReturnValueOnce(chain([{ id: S2 }])) // statusId belongs to the project
      .mockReturnValueOnce(chain([{ id: S1 }])) // fromStatusId belongs to the project
      .mockReturnValueOnce(
        chain([
          { id: 't-1', number: 1, title: 'A', statusId: S1, startDate: null },
          { id: 't-2', number: 2, title: 'B', statusId: S1, startDate: null },
        ]),
      );

    batchSelects();

    const result = await callTool('bulk_update_tasks', { projectId: P, fromStatusId: S1, statusId: S2 });
    expect(result.isError).toBe(false);
    expect(result.json()).toMatchObject({ count: 2, tasks: [{ identifier: 'NP-1' }, { identifier: 'NP-2' }] });
    // Lock, membership check, update: one transaction.
    expect(mockBatch).toHaveBeenCalledTimes(1);
    expect(mockBatch.mock.calls[0][0]).toHaveLength(3);
    expect(mockInsert).toHaveBeenCalledTimes(1); // the activity entries
  });

  it('bulk_update_tasks counts NP-1 and NP-01 as one task', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([projectRow()]))
      .mockReturnValueOnce(chain([{ id: 't-1', number: 1, title: 'A', statusId: S1, startDate: null }]));
    batchSelects();
    const result = await callTool('bulk_update_tasks', { projectId: P, identifiers: ['NP-1', 'np-01'], priority: 'high' });
    expect(result.isError).toBe(false);
    expect(result.json().count).toBe(1);
  });

  it('bulk_update_tasks refuses a due date before a task starts', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([projectRow()]))
      .mockReturnValueOnce(chain([{ id: 't-1', number: 4, title: 'A', statusId: S1, startDate: '2026-12-20' }]));
    const result = await callTool('bulk_update_tasks', { projectId: P, identifiers: ['NP-4'], dueDate: '2026-12-10' });
    expect(result.text).toBe('NP-4 starts on 2026-12-20, after that due date.');
    expect(mockBatch).not.toHaveBeenCalled();
  });

  it('bulk_update_tasks reports a change made meanwhile and writes nothing', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([projectRow()]))
      .mockReturnValueOnce(chain([{ id: 't-1', number: 1, title: 'A', statusId: S1, startDate: null }]));
    batchSelects();
    mockBatch.mockRejectedValueOnce(Object.assign(new Error('division by zero'), { code: '22012' }));
    const result = await callTool('bulk_update_tasks', { projectId: P, taskIds: ['44444444-4444-4444-8444-444444444444'], priority: 'low' });
    expect(result.isError).toBe(true);
    expect(result.text).toContain('Nothing was changed');
  });
});

describe('milestones', () => {
  const P = '11111111-1111-4111-8111-111111111111';
  const M = '44444444-4444-4444-8444-444444444444';
  const T = '11111111-1111-4111-8111-111111111111';
  const projectRow = (overrides: Record<string, unknown> = {}) => ({
    projectId: P,
    projectKey: 'NP',
    projectName: 'Website',
    projectDescription: null,
    projectStatus: null,
    projectClientName: null,
    projectDeadline: null,
    projectArchivedAt: null,
    workspaceId: 'ws-1',
    workspaceSlug: 'acme',
    role: 'member',
    shared: null,
    ...overrides,
  });

  beforeEach(() => {
    mockInsert.mockReturnValue(chain([]));
    mockUpdate.mockReturnValue(chain([]));
    mockDelete.mockReturnValue(chain([]));
  });

  it('manage_milestones create adds one to the project', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([projectRow()]))
      .mockReturnValueOnce(chain([{ total: 2 }]))
      .mockReturnValue(chain([])); // the lock and the in-batch check
    const values = vi.fn(() => chain([]));
    mockInsert.mockReturnValue({ values });
    mockBatch.mockResolvedValueOnce([[], [], [{ id: M, name: 'Beta', dueDate: '2027-02-11' }]]);
    const result = await callTool('manage_milestones', { action: 'create', projectId: P, name: 'Beta', dueDate: '2027-02-11' });
    expect(result.isError).toBe(false);
    expect(result.json()).toEqual({ milestone: { id: M, name: 'Beta', dueDate: '2027-02-11' } });
    expect(values).toHaveBeenCalledWith({ projectId: P, name: 'Beta', dueDate: '2027-02-11' });
    expect(mockPlanGate).toHaveBeenCalledWith('ws-1', 'milestones');
    // Lock the project, check the cap, insert: one transaction.
    expect(mockBatch.mock.calls[0][0]).toHaveLength(3);
  });

  it('manage_milestones create keeps the cap when another create wins the race', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([projectRow()]))
      .mockReturnValueOnce(chain([{ total: 49 }]))
      .mockReturnValue(chain([]));
    mockInsert.mockReturnValue({ values: () => chain([]) });
    mockBatch.mockRejectedValueOnce(Object.assign(new Error('division by zero'), { code: '22012' }));
    const result = await callTool('manage_milestones', { action: 'create', projectId: P, name: 'Beta' });
    expect(result.text).toBe('A project can have up to 50 milestones.');
  });

  it('manage_milestones create stops at the cap before writing', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([projectRow()]))
      .mockReturnValueOnce(chain([{ total: 50 }]));
    const result = await callTool('manage_milestones', { action: 'create', projectId: P, name: 'Beta' });
    expect(result.text).toBe('A project can have up to 50 milestones.');
    expect(mockBatch).not.toHaveBeenCalled();
  });

  it('bulk_update_tasks logs each task whose milestone changed', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([projectRow()]))
      .mockReturnValueOnce(
        chain([
          { id: 't-1', number: 1, title: 'A', statusId: 's', startDate: null, milestoneId: null },
          { id: 't-2', number: 2, title: 'B', statusId: 's', startDate: null, milestoneId: M },
        ]),
      )
      .mockReturnValueOnce(chain([{ id: M }])) // the milestone belongs to the project
      .mockReturnValueOnce(chain([])) // lock
      .mockReturnValueOnce(chain([])) // in-batch check
      .mockReturnValueOnce(chain([{ name: 'Beta' }]));
    mockBatch.mockResolvedValueOnce([]);
    const values = vi.fn(() => chain([]));
    mockInsert.mockReturnValue({ values });
    const result = await callTool('bulk_update_tasks', { projectId: P, identifiers: ['NP-1', 'NP-2'], milestoneId: M });
    expect(result.isError).toBe(false);
    expect(values).toHaveBeenCalledWith([
      expect.objectContaining({ taskId: 't-1', action: 'task.milestone_changed', metadata: { taskTitle: 'A', milestoneName: 'Beta' } }),
    ]);
  });

  it('manage_milestones create is part of Pro', async () => {
    mockPlanGate.mockResolvedValue(PLAN_GATE_MESSAGES.milestones);
    mockSelect.mockReturnValueOnce(chain([validUser])).mockReturnValueOnce(chain([projectRow()]));
    const result = await callTool('manage_milestones', { action: 'create', projectId: P, name: 'Beta' });
    expect(result.text).toBe(PLAN_GATE_MESSAGES.milestones);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('manage_milestones refuses a client guest', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([projectRow({ role: 'guest', shared: P })]));
    const result = await callTool('manage_milestones', { action: 'create', projectId: P, name: 'Beta' });
    expect(result.isError).toBe(true);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('manage_milestones delete works without Pro, scoped to its project', async () => {
    mockPlanGate.mockResolvedValue(PLAN_GATE_MESSAGES.milestones);
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([{ projectId: P }]))
      .mockReturnValueOnce(chain([projectRow()]));
    const result = await callTool('manage_milestones', { action: 'delete', milestoneId: M });
    expect(result.json()).toEqual({ deleted: true, milestoneId: M });
    expect(mockDelete).toHaveBeenCalledTimes(1);
  });

  it('manage_milestones update reports one deleted meanwhile', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([{ projectId: P }]))
      .mockReturnValueOnce(chain([projectRow()]));
    const result = await callTool('manage_milestones', { action: 'update', milestoneId: M, name: 'Public beta' });
    expect(result.text).toBe('That milestone no longer exists.');
  });

  it('manage_milestones rejects a bad date before anything else', async () => {
    mockSelect.mockReturnValueOnce(chain([validUser]));
    const result = await callTool('manage_milestones', { action: 'create', projectId: P, name: 'Beta', dueDate: '2027-02-30' });
    expect(result.text).toBe('dueDate must be a valid YYYY-MM-DD calendar date or null.');
  });

  it('update_task refuses a milestone from another project', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([taskAccessRow()]))
      .mockReturnValueOnce(chain([])); // not among this project's milestones
    const result = await callTool('update_task', { taskId: T, milestoneId: M });
    expect(result.text).toBe('Unknown milestone for this project. See manage_milestones action="list".');
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('update_task puts a task in a milestone and logs it', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([taskAccessRow()]))
      .mockReturnValueOnce(chain([{ id: M }]))
      .mockReturnValueOnce(chain([{ name: 'Beta' }]));
    const set = vi.fn(() => chain([{ id: T, number: 12, title: 'Fix footer', milestoneId: M }]));
    mockUpdate.mockReturnValue({ set });
    const values = vi.fn(() => chain([]));
    mockInsert.mockReturnValue({ values });
    const result = await callTool('update_task', { taskId: T, milestoneId: M });
    expect(result.isError).toBe(false);
    expect(set).toHaveBeenCalledWith({ milestoneId: M });
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'task.milestone_changed', metadata: { taskTitle: 'Fix footer', milestoneName: 'Beta' } }),
    );
  });

  it('update_task can take a task out of its milestone without Pro', async () => {
    mockPlanGate.mockResolvedValue(PLAN_GATE_MESSAGES.milestones);
    mockSelect.mockReturnValueOnce(chain([validUser])).mockReturnValueOnce(chain([taskAccessRow({ milestoneId: M })]));
    const set = vi.fn(() => chain([{ id: T, number: 12, title: 'Fix footer', milestoneId: null }]));
    mockUpdate.mockReturnValue({ set });
    const result = await callTool('update_task', { taskId: T, milestoneId: null });
    expect(result.isError).toBe(false);
    expect(set).toHaveBeenCalledWith({ milestoneId: null });
    expect(mockPlanGate).not.toHaveBeenCalled();
  });

  it('update_task says so when the task moved away meanwhile', async () => {
    mockSelect.mockReturnValueOnce(chain([validUser])).mockReturnValueOnce(chain([taskAccessRow()]));
    mockUpdate.mockReturnValue({ set: () => chain([]) });
    const result = await callTool('update_task', { taskId: T, priority: 'low' });
    expect(result.text).toBe('That task was just moved to another project. Look it up again and retry.');
  });

  it('create_task with a milestone is part of Pro', async () => {
    mockPlanGate.mockResolvedValue(PLAN_GATE_MESSAGES.milestones);
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([projectRow()]))
      .mockReturnValueOnce(chain([{ id: 'st-1', isDefault: true }]));
    const result = await callTool('create_task', { projectId: P, title: 'Wireframes', milestoneId: M });
    expect(result.text).toBe(PLAN_GATE_MESSAGES.milestones);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('a row deleted meanwhile comes back as a clear message', async () => {
    mockSelect
      .mockReturnValueOnce(chain([validUser]))
      .mockReturnValueOnce(chain([taskAccessRow()]))
      .mockReturnValueOnce(chain([{ id: M }]));
    const fk = Object.assign(new Error('violates foreign key'), { code: '23503' });
    mockUpdate.mockReturnValue({ set: () => ({ where: () => ({ returning: () => Promise.reject(fk) }) }) });
    const result = await callTool('update_task', { taskId: T, milestoneId: M });
    expect(result.text).toContain('Something this refers to (a milestone, label or column) was just deleted.');
    expect(result.text).toContain('check the current state');
  });
});
