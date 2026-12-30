import { describe, it, expect } from 'vitest';
import { compareMilestones, milestoneProgress } from '@/features/milestones/progress';
import { groupMarkers, markerLabel, markerState } from '@/features/milestones/components/milestone-markers';

const m = (id: string, name: string, dueDate: string | null) => ({ id, name, dueDate });
const t = (id: string, milestoneId: string | null, done = false) => ({ id, milestoneId, done });

describe('milestoneProgress', () => {
  const milestones = [m('launch', 'Launch', '2027-03-01'), m('extra', 'Nice to have', null), m('beta', 'Beta', '2027-02-11')];

  it('orders by date, undated last, and counts done tasks', () => {
    const rows = milestoneProgress(
      milestones,
      [t('1', 'beta', true), t('2', 'beta'), t('3', 'launch'), t('4', null), t('5', 'gone')],
      '2027-01-10',
    );
    expect(rows.map((r) => [r.milestone.id, r.done, r.total])).toEqual([
      ['beta', 1, 2],
      ['launch', 0, 1],
      ['extra', 0, 0],
    ]);
    expect(rows.every((r) => !r.complete && !r.late)).toBe(true);
  });

  it('is complete when every task is done, late when the day passed first', () => {
    const rows = milestoneProgress(milestones, [t('1', 'beta', true), t('2', 'launch')], '2027-03-02');
    const byId = Object.fromEntries(rows.map((r) => [r.milestone.id, r]));
    expect(byId.beta).toMatchObject({ complete: true, late: false });
    expect(byId.launch).toMatchObject({ complete: false, late: true });
    // Undated or empty milestones are never complete; undated ones never late.
    expect(byId.extra).toMatchObject({ complete: false, late: false });
  });

  it('is not late on its own day', () => {
    const [beta] = milestoneProgress([m('beta', 'Beta', '2027-02-11')], [t('1', 'beta')], '2027-02-11');
    expect(beta.late).toBe(false);
  });
});

describe('compareMilestones', () => {
  it('sorts same-day and undated milestones by name', () => {
    const list = [m('c', 'charlie', null), m('b', 'Bravo', '2027-01-01'), m('a', 'alpha', '2027-01-01'), m('d', 'Delta', null)];
    expect([...list].sort(compareMilestones).map((x) => x.id)).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('timeline markers', () => {
  const beta = { id: 'beta', name: 'Beta', dueDate: '2020-02-11', done: 1, total: 3 };

  it('reads open, late or complete', () => {
    expect(markerState(beta, '2020-02-11')).toBe('open');
    expect(markerState(beta, '2020-02-12')).toBe('late');
    expect(markerState({ ...beta, done: 3 }, '2020-02-12')).toBe('complete');
    expect(markerState({ ...beta, done: 0, total: 0 }, '2020-01-01')).toBe('open');
  });

  it('describes itself for screen readers', () => {
    expect(markerLabel(beta, 'late')).toBe('Milestone Beta, due Feb 11, 2020, 1 of 3 done, late');
    expect(markerLabel({ ...beta, total: 0, done: 0 }, 'open')).toBe('Milestone Beta, due Feb 11, 2020, no tasks');
  });
});

describe('groupMarkers', () => {
  it('puts same-day milestones on one diamond, the most urgent state winning', () => {
    const groups = groupMarkers(
      [
        { id: 'a', name: 'Design', dueDate: '2020-02-11', done: 2, total: 2 },
        { id: 'b', name: 'Copy', dueDate: '2020-02-11', done: 0, total: 1 },
        { id: 'c', name: 'Launch', dueDate: '2020-03-01', done: 1, total: 1 },
      ],
      '2020-02-12',
    );
    expect(groups.map((g) => [g.dueDate, g.list.map((m) => m.id), g.state])).toEqual([
      ['2020-02-11', ['a', 'b'], 'late'],
      ['2020-03-01', ['c'], 'complete'],
    ]);
    expect(groups[0].labels).toEqual([
      'Milestone Design, due Feb 11, 2020, 2 of 2 done',
      'Milestone Copy, due Feb 11, 2020, 0 of 1 done, late',
    ]);
  });
});
