import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chain } from '../helpers/db-mock';

const db = vi.hoisted(() => ({ select: vi.fn(), execute: vi.fn() }));
vi.mock('@/db/drizzle', () => ({ db }));

import { applyPrepaidPayment } from '@/lib/prepaid-payments';

const paidAt = new Date('2027-01-10T08:00:00Z');
const received = { amountIdr: 99_000, transactionId: 'tx-1', method: 'qris', paidAt };
const row = {
  status: 'pending',
  plan: 'pro',
  months: 1,
  amountIdr: 99_000,
  workspaceId: 'ws-1',
  currentPlan: null as string | null,
  currentEndsAt: null as Date | null,
  trialEndsAt: null,
};

beforeEach(() => vi.resetAllMocks());

describe('applyPrepaidPayment', () => {
  it('extends the plan, also for a payment that had expired here', async () => {
    db.execute.mockResolvedValue({ rows: [{ id: 'pay-1' }] });
    for (const status of ['pending', 'expired', 'failed']) {
      db.select.mockReturnValueOnce(chain([{ ...row, status }]));
      expect(await applyPrepaidPayment('pay-1', received)).toEqual({
        outcome: 'applied',
        prepaid: { plan: 'pro', endsAt: new Date('2027-02-10T08:00:00Z') },
      });
    }
  });

  it.each([
    ['a repeated notification', { status: 'paid' }, { outcome: 'already' }],
    ['a refunded payment', { status: 'refunded' }, { outcome: 'already' }],
    ['the wrong amount', { amountIdr: 249_000 }, { outcome: 'wrong_amount', expected: 249_000 }],
    ['a deleted workspace', { workspaceId: null }, { outcome: 'no_workspace' }],
    ['a period we do not sell', { months: 5 }, { outcome: 'unknown' }],
  ])('changes nothing for %s', async (_name, change, expected) => {
    db.select.mockReturnValueOnce(chain([{ ...row, ...change }]));
    expect(await applyPrepaidPayment('pay-1', received)).toEqual(expected);
    expect(db.execute).not.toHaveBeenCalled();
  });

  it('changes nothing for a payment it does not know', async () => {
    db.select.mockReturnValueOnce(chain([]));
    expect(await applyPrepaidPayment('nope', received)).toEqual({ outcome: 'unknown' });
    expect(db.execute).not.toHaveBeenCalled();
  });

  it('works the date out again when another payment got in first', async () => {
    db.select
      .mockReturnValueOnce(chain([row]))
      .mockReturnValueOnce(chain([{ ...row, currentPlan: 'pro', currentEndsAt: new Date('2027-02-10T08:00:00Z') }]));
    db.execute.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [{ id: 'pay-1' }] });
    expect(await applyPrepaidPayment('pay-1', received)).toEqual({
      outcome: 'applied',
      prepaid: { plan: 'pro', endsAt: new Date('2027-03-10T08:00:00Z') },
    });
  });
});
