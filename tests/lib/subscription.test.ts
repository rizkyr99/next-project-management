import { describe, it, expect, vi, beforeEach } from 'vitest';
import { chain } from '../helpers/db-mock';

const db = vi.hoisted(() => ({ select: vi.fn() }));
vi.mock('@/db/drizzle', () => ({ db }));
const polar = vi.hoisted(() => ({
  subscriptions: { revoke: vi.fn() },
}));
vi.mock('@/lib/polar', () => ({ polar }));

import {
  cancelWorkspaceSubscription,
  getWorkspacePlan,
  memberLimitProblem,
  planGateProblem,
  planState,
  trialEndForNewWorkspace,
} from '@/lib/subscription';
import {
  memberLimitMessage,
  PLAN_GATE_MESSAGES,
  planAllows,
  requiredPlanFor,
  TRIAL_DAYS,
  trialDaysLeftLabel,
  upgradeReasonFor,
} from '@/lib/plans';

describe('trials (E2)', () => {
  const NOW = new Date('2026-12-01T12:00:00Z');
  const inDays = (n: number) => new Date(NOW.getTime() + n * 86_400_000);

  it('gives Studio during an unexpired trial, and Free after it', () => {
    expect(planState(null, inDays(3), NOW)).toEqual({
      plan: 'studio',
      paid: false,
      paidWith: null,
      prepaid: null,
      overridden: false,
      overrideEndsAt: null,
      overrideNote: null,
      onTrial: true,
      trialEndsAt: inDays(3),
    });
    expect(planState(null, inDays(-1), NOW)).toMatchObject({ plan: 'free', onTrial: false, overridden: false });
    expect(planState(null, null, NOW)).toMatchObject({ plan: 'free', onTrial: false, overridden: false });
  });

  it('turns prepaid plans on until the grace days are over', () => {
    const pro = (days: number) => ({ plan: 'pro', endsAt: inDays(days) });
    expect(planState(null, null, NOW, null, pro(10))).toMatchObject({
      plan: 'pro',
      paid: true,
      paidWith: 'prepaid',
      prepaid: { plan: 'pro', endsAt: inDays(10) },
    });
    expect(planState(null, null, NOW, null, pro(-2))).toMatchObject({ plan: 'pro', paidWith: 'prepaid' });
    expect(planState(null, null, NOW, null, pro(-3))).toMatchObject({ plan: 'free', paid: false, paidWith: null, prepaid: null });
    // Bought during the trial: Studio stays until the trial ends, with no trial countdown.
    expect(planState(null, inDays(3), NOW, null, pro(33))).toMatchObject({ plan: 'studio', paid: true, onTrial: false });
    // Both ways of paying at once: the higher plan.
    expect(planState({ status: 'active', plan: 'pro' }, null, NOW, null, { plan: 'studio', endsAt: inDays(5) })).toMatchObject({
      plan: 'studio',
      paidWith: 'polar',
    });
    expect(planState(null, null, NOW, { plan: 'studio', endsAt: null }, pro(10))).toMatchObject({
      plan: 'studio',
      overridden: true,
      paid: true,
    });
  });

  it('honours permanent and time-limited admin plan overrides', () => {
    expect(
      planState(null, inDays(3), NOW, { plan: 'studio', endsAt: null, note: 'Internal workspace' }),
    ).toEqual({
      plan: 'studio',
      paid: false,
      paidWith: null,
      prepaid: null,
      overridden: true,
      overrideEndsAt: null,
      overrideNote: 'Internal workspace',
      onTrial: false,
      trialEndsAt: inDays(3),
    });

    expect(
      planState(null, null, NOW, { plan: 'pro', endsAt: inDays(30), note: 'Partner comp' }),
    ).toMatchObject({
      plan: 'pro',
      paid: false,
      overridden: true,
      overrideEndsAt: inDays(30),
      overrideNote: 'Partner comp',
      onTrial: false,
    });

    // Expired override falls back to active trial or Free.
    expect(
      planState(null, inDays(5), NOW, { plan: 'pro', endsAt: inDays(-1), note: 'Expired' }),
    ).toMatchObject({
      plan: 'studio',
      paid: false,
      overridden: false,
      overrideEndsAt: null,
      overrideNote: null,
      onTrial: true,
    });
    expect(
      planState(null, inDays(-2), NOW, { plan: 'studio', endsAt: inDays(-1) }),
    ).toMatchObject({
      plan: 'free',
      paid: false,
      overridden: false,
      onTrial: false,
    });

    // When both paid and overridden exist, the higher tier wins.
    expect(
      planState({ status: 'active', plan: 'pro' }, null, NOW, { plan: 'studio', endsAt: null }),
    ).toMatchObject({ plan: 'studio', paid: true, overridden: true });
    expect(
      planState({ status: 'active', plan: 'studio' }, null, NOW, { plan: 'pro', endsAt: null }),
    ).toMatchObject({ plan: 'studio', paid: true, overridden: false });
  });

  it('counts paying as Pro or Studio, and not as a trial', () => {
    expect(planState({ status: 'active', plan: 'pro' }, inDays(3), NOW)).toMatchObject({
      plan: 'pro',
      paid: true,
      onTrial: false,
    });
    expect(planState({ status: 'active', plan: 'studio' }, inDays(3), NOW)).toMatchObject({
      plan: 'studio',
      paid: true,
      onTrial: false,
    });
    expect(planState({ status: 'canceled', plan: 'pro' }, inDays(-1), NOW)).toMatchObject({
      plan: 'free',
      paid: false,
    });
  });

  it('gives one trial per owner', async () => {
    rows([]);
    expect(await trialEndForNewWorkspace('u-1', NOW)).toEqual(inDays(TRIAL_DAYS));
    rows([{ id: 'ws-old' }]);
    expect(await trialEndForNewWorkspace('u-1', NOW)).toBeNull();
  });

  it('says how long is left, rounding up to whole days', () => {
    expect(trialDaysLeftLabel(inDays(14), NOW)).toBe('14 days left');
    expect(trialDaysLeftLabel(new Date(NOW.getTime() + 3_600_000), NOW)).toBe('1 day left');
    expect(trialDaysLeftLabel(inDays(1.5), NOW)).toBe('2 days left');
    expect(trialDaysLeftLabel(NOW, NOW)).toBe('Ends today');
  });
});

describe('upgradeReasonFor & requiredPlanFor', () => {
  it('recognises each gate’s message and member limits, and nothing else', () => {
    expect(upgradeReasonFor(PLAN_GATE_MESSAGES.shareLinks)).toBe('shareLinks');
    expect(upgradeReasonFor(PLAN_GATE_MESSAGES.clientGuests)).toBe('clientGuests');
    expect(upgradeReasonFor(memberLimitMessage(3, 'free'))).toBe('members');
    expect(upgradeReasonFor(memberLimitMessage(8, 'pro'))).toBe('members');
    expect(upgradeReasonFor('Not found.')).toBeNull();
    expect(upgradeReasonFor(undefined)).toBeNull();
  });

  it('maps each reason to the lowest tier that unlocks it', () => {
    expect(requiredPlanFor('calendar')).toBe('pro');
    expect(requiredPlanFor('shareLinks')).toBe('pro');
    expect(requiredPlanFor('savedTemplates')).toBe('pro');
    expect(requiredPlanFor('clientGuests')).toBe('studio');
    expect(requiredPlanFor('approvals')).toBe('studio');
    expect(requiredPlanFor('workload')).toBe('studio');
    expect(requiredPlanFor('members', 'free')).toBe('pro');
    expect(requiredPlanFor('members', 'pro')).toBe('studio');
  });
});

/** Queue the rows each successive db.select() resolves to. */
function rows(...results: unknown[][]) {
  for (const r of results) db.select.mockReturnValueOnce(chain(r));
}

const pro = { plan: 'pro', status: 'active', polarSubscriptionId: 'sub_1' };
const studio = { plan: 'studio', status: 'active', polarSubscriptionId: 'sub_2' };

beforeEach(() => vi.resetAllMocks());

describe('getWorkspacePlan', () => {
  it('is Free without a subscription, or when it ended', async () => {
    rows([]);
    expect(await getWorkspacePlan('ws')).toBe('free');
    rows([{ ...pro, status: 'canceled' }]);
    expect(await getWorkspacePlan('ws')).toBe('free');
    rows([{ ...studio, status: 'unpaid' }]);
    expect(await getWorkspacePlan('ws')).toBe('free');
  });

  it('keeps paid tier while active, trialing, or retrying a failed payment', async () => {
    for (const status of ['active', 'trialing', 'past_due']) {
      rows([{ ...pro, status }]);
      expect(await getWorkspacePlan('ws')).toBe('pro');
      rows([{ ...studio, status }]);
      expect(await getWorkspacePlan('ws')).toBe('studio');
    }
  });
});

describe('plan gates', () => {
  it('separates Pro features and Studio features cleanly', () => {
    for (const f of ['calendar', 'savedTemplates', 'shareLinks'] as const) {
      expect(planAllows('free', f)).toBe(false);
      expect(planAllows('pro', f)).toBe(true);
      expect(planAllows('studio', f)).toBe(true);
    }
    for (const f of ['clientGuests', 'approvals', 'workload'] as const) {
      expect(planAllows('free', f)).toBe(false);
      expect(planAllows('pro', f)).toBe(false);
      expect(planAllows('studio', f)).toBe(true);
    }
  });

  it('explains a stopped gate, and lets the right tier through', async () => {
    rows([]);
    expect(await planGateProblem('ws', 'approvals')).toBe(PLAN_GATE_MESSAGES.approvals);
    rows([pro]);
    expect(await planGateProblem('ws', 'approvals')).toBe(PLAN_GATE_MESSAGES.approvals);
    rows([studio]);
    expect(await planGateProblem('ws', 'approvals')).toBeNull();
  });
});

describe('memberLimitProblem', () => {
  it('counts members and pending team invites against Free’s 3-member cap', async () => {
    rows([], [{ n: 2 }], [{ n: 0 }]);
    expect(await memberLimitProblem('ws')).toBeNull();
    rows([], [{ n: 2 }], [{ n: 1 }]);
    expect(await memberLimitProblem('ws')).toMatch(/up to 3 team members/);
  });

  it('enforces Pro’s 8-member cap', async () => {
    rows([pro], [{ n: 7 }], [{ n: 0 }]);
    expect(await memberLimitProblem('ws')).toBeNull();
    rows([pro], [{ n: 8 }], [{ n: 0 }]);
    expect(await memberLimitProblem('ws')).toMatch(/Pro workspaces have up to 8 team members/);
  });

  it('can leave pending invites out (when one is being accepted)', async () => {
    rows([], [{ n: 2 }]);
    expect(await memberLimitProblem('ws', { includePendingInvites: false })).toBeNull();
    rows([], [{ n: 3 }]);
    expect(await memberLimitProblem('ws', { includePendingInvites: false })).toMatch(/clients don’t count/);
  });

  it('has no limit on Studio', async () => {
    rows([studio]);
    expect(await memberLimitProblem('ws', { adding: 50 })).toBeNull();
  });
});

describe('cancelWorkspaceSubscription', () => {
  it('revokes a live Polar subscription and skips ended or missing ones', async () => {
    rows([pro]);
    await cancelWorkspaceSubscription('ws');
    expect(polar.subscriptions.revoke).toHaveBeenCalledWith('sub_1');
    rows([{ ...pro, status: 'canceled' }]);
    await cancelWorkspaceSubscription('ws');
    rows([]);
    await cancelWorkspaceSubscription('ws');
    expect(polar.subscriptions.revoke).toHaveBeenCalledTimes(1);
  });
});
