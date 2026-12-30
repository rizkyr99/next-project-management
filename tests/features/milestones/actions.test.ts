import { describe, it, expect, vi, beforeEach } from 'vitest';
import { chain } from '../../helpers/db-mock';

const db = vi.hoisted(() => ({ select: vi.fn(), insert: vi.fn(), update: vi.fn(), delete: vi.fn() }));
vi.mock('@/db/drizzle', () => ({ db }));
vi.mock('@/lib/auth', () => ({ auth: { api: { getSession: vi.fn() } } }));
vi.mock('@/lib/subscription', () => ({ planGateProblem: vi.fn(async () => null) }));
vi.mock('@/lib/activity', () => ({ insertActivity: vi.fn() }));
vi.mock('@/lib/authz', async (orig) => ({
  ...(await orig<typeof import('@/lib/authz')>()),
  requireProjectAccess: vi.fn(),
  requireTaskAccess: vi.fn(),
}));

import { insertActivity } from '@/lib/activity';
import { AuthzError, requireProjectAccess, requireTaskAccess } from '@/lib/authz';
import { PLAN_GATE_MESSAGES } from '@/lib/plans';
import { planGateProblem } from '@/lib/subscription';
import { createMilestone, deleteMilestone, setTaskMilestone, updateMilestone } from '@/features/milestones/actions';

const PROJECT = '11111111-1111-4111-8111-111111111111';
const TASK = '22222222-2222-4222-8222-222222222222';
const M1 = '33333333-3333-4333-8333-333333333333';
const ws = { id: 'ws-1', slug: 'acme' };
const session = { user: { id: 'u-1' } };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(planGateProblem).mockResolvedValue(null);
  vi.mocked(requireProjectAccess).mockResolvedValue({ session, workspace: ws, project: { id: PROJECT } } as never);
  vi.mocked(requireTaskAccess).mockResolvedValue({
    session,
    workspace: ws,
    project: { id: PROJECT },
    task: { id: TASK, title: 'Wireframes' },
  } as never);
});

describe('createMilestone', () => {
  it('adds a trimmed milestone to the project', async () => {
    db.select.mockReturnValueOnce(chain([{ total: 2 }]));
    const values = vi.fn(() => chain([{ id: M1, name: 'Beta', dueDate: '2027-02-11' }]));
    db.insert.mockReturnValue({ values });
    const res = await createMilestone({ projectId: PROJECT, name: '  Beta ', dueDate: '2027-02-11' });
    expect(res).toEqual({ milestone: { id: M1, name: 'Beta', dueDate: '2027-02-11' } });
    expect(values).toHaveBeenCalledWith({ projectId: PROJECT, name: 'Beta', dueDate: '2027-02-11' });
  });

  it('is part of Pro', async () => {
    vi.mocked(planGateProblem).mockResolvedValue(PLAN_GATE_MESSAGES.milestones);
    const res = await createMilestone({ projectId: PROJECT, name: 'Beta', dueDate: null });
    expect(res).toEqual({ error: PLAN_GATE_MESSAGES.milestones });
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('stops at the per-project limit', async () => {
    db.select.mockReturnValueOnce(chain([{ total: 50 }]));
    const res = await createMilestone({ projectId: PROJECT, name: 'One more', dueDate: null });
    expect(res.error).toMatch(/up to 50 milestones/);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('rejects a blank name or a bad date before any access check', async () => {
    expect(await createMilestone({ projectId: PROJECT, name: '   ', dueDate: null })).toHaveProperty('error');
    expect(await createMilestone({ projectId: PROJECT, name: 'Beta', dueDate: '2027-13-40' })).toHaveProperty('error');
    expect(requireProjectAccess).not.toHaveBeenCalled();
  });
});

describe('updateMilestone and deleteMilestone', () => {
  it('checks access through the milestone’s own project', async () => {
    db.select.mockReturnValueOnce(chain([{ id: M1, name: 'Beta', projectId: PROJECT }]));
    const set = vi.fn(() => chain(undefined));
    db.update.mockReturnValue({ set });
    expect(await updateMilestone({ milestoneId: M1, name: 'Public beta', dueDate: null })).toEqual({ success: true });
    expect(requireProjectAccess).toHaveBeenCalledWith(PROJECT);
    expect(set).toHaveBeenCalledWith({ name: 'Public beta', dueDate: null });
  });

  it('treats an unknown milestone as not found', async () => {
    db.select.mockReturnValueOnce(chain([]));
    const res = await deleteMilestone({ milestoneId: M1 });
    expect(res).toHaveProperty('error');
    expect(db.delete).not.toHaveBeenCalled();
  });

  it('lets a workspace without Pro delete its old milestones', async () => {
    vi.mocked(planGateProblem).mockResolvedValue(PLAN_GATE_MESSAGES.milestones);
    db.select.mockReturnValueOnce(chain([{ id: M1, name: 'Beta', projectId: PROJECT }]));
    db.delete.mockReturnValue(chain(undefined));
    expect(await deleteMilestone({ milestoneId: M1 })).toEqual({ success: true });
  });

  it('refuses a guest (client)', async () => {
    db.select.mockReturnValueOnce(chain([{ id: M1, name: 'Beta', projectId: PROJECT }]));
    vi.mocked(requireProjectAccess).mockRejectedValue(new AuthzError());
    expect(await deleteMilestone({ milestoneId: M1 })).toHaveProperty('error');
    expect(db.delete).not.toHaveBeenCalled();
  });
});

describe('setTaskMilestone', () => {
  it('puts a task in a milestone of its own project and logs it', async () => {
    db.select.mockReturnValueOnce(chain([{ name: 'Beta' }]));
    const set = vi.fn(() => chain(undefined));
    db.update.mockReturnValue({ set });
    expect(await setTaskMilestone({ taskId: TASK, milestoneId: M1 })).toEqual({ success: true });
    expect(set).toHaveBeenCalledWith({ milestoneId: M1 });
    expect(insertActivity).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'task.milestone_changed', metadata: { taskTitle: 'Wireframes', milestoneName: 'Beta' } }),
    );
  });

  it('refuses a milestone from another project', async () => {
    db.select.mockReturnValueOnce(chain([]));
    const res = await setTaskMilestone({ taskId: TASK, milestoneId: M1 });
    expect(res).toEqual({ error: 'That milestone no longer exists.' });
    expect(db.update).not.toHaveBeenCalled();
  });

  it('can always take a task out of its milestone, even without Pro', async () => {
    vi.mocked(planGateProblem).mockResolvedValue(PLAN_GATE_MESSAGES.milestones);
    const set = vi.fn(() => chain(undefined));
    db.update.mockReturnValue({ set });
    expect(await setTaskMilestone({ taskId: TASK, milestoneId: null })).toEqual({ success: true });
    expect(set).toHaveBeenCalledWith({ milestoneId: null });
    expect(db.select).not.toHaveBeenCalled();
  });

  it('is part of Pro when adding', async () => {
    vi.mocked(planGateProblem).mockResolvedValue(PLAN_GATE_MESSAGES.milestones);
    expect(await setTaskMilestone({ taskId: TASK, milestoneId: M1 })).toEqual({ error: PLAN_GATE_MESSAGES.milestones });
    expect(db.update).not.toHaveBeenCalled();
  });
});
