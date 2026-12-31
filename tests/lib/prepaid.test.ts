import { describe, expect, it } from 'vitest';
import { activePrepaid, addMonths, extendPrepaid, prepaidPriceIdr } from '@/lib/prepaid';

const NOW = new Date('2027-01-10T08:00:00Z');
const at = (iso: string) => new Date(`${iso}T08:00:00Z`);
const none = { plan: null, endsAt: null, trialEndsAt: null };

describe('prepaid plans', () => {
  it('prices 12 months as 10', () => {
    expect(prepaidPriceIdr('pro', 1)).toBe(99_000);
    expect(prepaidPriceIdr('pro', 12)).toBe(99_000 * 10);
    expect(prepaidPriceIdr('studio', 1)).toBe(249_000);
    expect(prepaidPriceIdr('studio', 12)).toBe(249_000 * 10);
  });

  it('loses no days when renewing month by month through February', () => {
    let end = at('2026-12-31');
    for (let i = 0; i < 4; i++) end = addMonths(end, 1);
    expect(end).toEqual(at('2027-04-30'));
    expect(addMonths(at('2027-01-30'), 1)).toEqual(at('2027-02-28'));
  });

  it('adds calendar months, and keeps to the last day of short ones', () => {
    expect(addMonths(at('2027-01-10'), 1)).toEqual(at('2027-02-10'));
    expect(addMonths(at('2027-01-31'), 1)).toEqual(at('2027-02-28'));
    expect(addMonths(at('2028-01-31'), 1)).toEqual(at('2028-02-29'));
    expect(addMonths(at('2028-02-29'), 12)).toEqual(at('2029-02-28'));
    expect(addMonths(at('2027-12-15'), 1)).toEqual(at('2028-01-15'));
  });

  it('stays on through the grace days', () => {
    expect(activePrepaid('pro', at('2027-01-08'), NOW)).toEqual({ plan: 'pro', endsAt: at('2027-01-08') });
    expect(activePrepaid('pro', at('2027-01-07'), NOW)).toBeNull();
    expect(activePrepaid('free', at('2027-02-01'), NOW)).toBeNull();
    expect(activePrepaid('pro', null, NOW)).toBeNull();
  });

  it('starts now, or when the trial ends', () => {
    expect(extendPrepaid(none, { plan: 'pro', months: 1 }, NOW)).toEqual({ plan: 'pro', endsAt: at('2027-02-10') });
    expect(extendPrepaid({ ...none, trialEndsAt: at('2027-01-20') }, { plan: 'pro', months: 1 }, NOW)).toEqual({
      plan: 'pro',
      endsAt: at('2027-02-20'),
    });
    expect(extendPrepaid({ ...none, trialEndsAt: at('2027-01-01') }, { plan: 'studio', months: 12 }, NOW)).toEqual({
      plan: 'studio',
      endsAt: at('2028-01-10'),
    });
  });

  it('adds to the time left when renewing, also in the grace days, but not after them', () => {
    const renew = (endsAt: string) =>
      extendPrepaid({ plan: 'pro', endsAt: at(endsAt), trialEndsAt: null }, { plan: 'pro', months: 1 }, NOW).endsAt;
    expect(renew('2027-01-25')).toEqual(at('2027-02-25'));
    expect(renew('2027-01-08')).toEqual(at('2027-02-08'));
    expect(renew('2027-01-02')).toEqual(at('2027-02-10'));
  });

  it('turns unused Pro time into Studio time by price', () => {
    const { plan, endsAt } = extendPrepaid(
      { plan: 'pro', endsAt: at('2027-02-04'), trialEndsAt: null }, // 25 days left
      { plan: 'studio', months: 1 },
      NOW,
    );
    expect(plan).toBe('studio');
    const extraDays = (endsAt.getTime() - at('2027-02-10').getTime()) / 86_400_000;
    expect(extraDays).toBeCloseTo((25 * 99) / 249, 5);
  });

  it('does not count trial days as unused Pro time', () => {
    const { endsAt } = extendPrepaid(
      { plan: 'pro', endsAt: at('2027-02-20'), trialEndsAt: at('2027-01-20') }, // 31 days, after the trial
      { plan: 'studio', months: 1 },
      NOW,
    );
    const extraDays = (endsAt.getTime() - at('2027-02-20').getTime()) / 86_400_000;
    expect(extraDays).toBeCloseTo((31 * 99) / 249, 5);
  });

  it('never moves a workspace down while Studio time is left, and starts Pro once it is used up', () => {
    const left = extendPrepaid(
      { plan: 'studio', endsAt: at('2027-02-10'), trialEndsAt: null },
      { plan: 'pro', months: 1 },
      NOW,
    );
    expect(left.plan).toBe('studio');
    expect((left.endsAt.getTime() - at('2027-02-10').getTime()) / 86_400_000).toBeCloseTo((28 * 99) / 249, 5);
    expect(
      extendPrepaid({ plan: 'studio', endsAt: at('2027-01-09'), trialEndsAt: null }, { plan: 'pro', months: 1 }, NOW),
    ).toEqual({ plan: 'pro', endsAt: at('2027-02-10') });
  });
});
