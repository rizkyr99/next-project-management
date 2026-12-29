import { describe, it, expect } from 'vitest';
import { dueGroup, dueGroupInZone, groupByDue, groupByProject, isValidTimeZone } from '@/features/tasks/due-groups';

// Wednesday 18 Nov 2026, 15:00 local time.
const now = new Date(2026, 10, 18, 15, 0);
const at = (day: number, hour = 12) => new Date(2026, 10, day, hour);

describe('dueGroup', () => {
  it('uses calendar days in local time', () => {
    expect(dueGroup(at(17, 23))).toBe('overdue');
    expect(dueGroup(at(18, 9), now)).toBe('today'); // earlier today is still "today", not overdue
    expect(dueGroup(at(18, 23), now)).toBe('today');
    expect(dueGroup(at(19, 0), now)).toBe('week');
    expect(dueGroup(at(24, 23), now)).toBe('week');
    expect(dueGroup(at(25, 0), now)).toBe('later');
    expect(dueGroup(null, now)).toBe('none');
  });

  it('accepts ISO strings (as they arrive from the server)', () => {
    expect(dueGroup(at(17).toISOString(), now)).toBe('overdue');
  });
});

describe('groupByDue', () => {
  it('returns non-empty groups in order, earliest first and then by priority', () => {
    const tasks = [
      { id: 'later', dueDate: at(30), priority: 'low' as const },
      { id: 'none', dueDate: null, priority: 'high' as const },
      { id: 'today-low', dueDate: at(18, 17), priority: 'low' as const },
      { id: 'today-high', dueDate: at(18, 17), priority: 'high' as const },
      { id: 'late', dueDate: at(10), priority: 'medium' as const },
    ];
    const groups = groupByDue(tasks, now);
    expect(groups.map((g) => g.key)).toEqual(['overdue', 'today', 'later', 'none']);
    expect(groups[1].tasks.map((t) => t.id)).toEqual(['today-high', 'today-low']);
  });

  it('puts finished tasks in Done at the end, never in Overdue', () => {
    const groups = groupByDue(
      [
        { id: 'shipped', dueDate: at(10), priority: 'high' as const, done: true },
        { id: 'late', dueDate: at(12), priority: 'medium' as const },
      ],
      now,
    );
    expect(groups.map((g) => [g.key, g.tasks.map((t) => t.id)])).toEqual([
      ['overdue', ['late']],
      ['done', ['shipped']],
    ]);
  });
});

describe('calendar days (B4)', () => {
  it('reads and writes local days, so the date never shifts with the time zone', async () => {
    const { parseDay, dayKey, formatDay } = await import('@/features/tasks/due');
    expect(dayKey(parseDay('2026-12-01'))).toBe('2026-12-01');
    expect(parseDay('2026-12-01').getHours()).toBe(0);
    expect(formatDay('2026-12-01', new Date(2026, 5, 1))).toBe('Dec 1');
    expect(formatDay('2027-01-04', new Date(2026, 5, 1))).toBe('Jan 4, 2027');
  });
});

describe('groupByProject', () => {
  it('orders projects by name, open work by due date, then finished work', () => {
    const t = (id: string, projectName: string, dueDate: Date | null, done = false) => ({
      id,
      projectId: projectName.toLowerCase(),
      projectName,
      dueDate,
      priority: 'medium' as const,
      done,
    });
    const groups = groupByProject([
      t('a', 'Website', new Date(2026, 11, 5)),
      t('b', 'Brand', null),
      t('c', 'Website', new Date(2026, 11, 1), true),
      t('d', 'Website', new Date(2026, 11, 3)),
      t('e', 'brand kit', new Date(2026, 11, 2)),
    ]);
    expect(groups.map((g) => g.label)).toEqual(['Brand', 'brand kit', 'Website']);
    expect(groups[2].tasks.map((x) => x.id)).toEqual(['d', 'a', 'c']);
  });
});

describe('dueGroupInZone', () => {
  // 29 Dec 2026, 20:00 UTC = 30 Dec 03:00 in Jakarta (UTC+7).
  const utcNow = new Date('2026-12-29T20:00:00Z');

  it('uses the calendar day in the given zone for timed due dates', () => {
    const timed = '2026-12-29T22:00:00Z'; // 29 Dec in UTC, 30 Dec in Jakarta
    expect(dueGroupInZone(timed, true, 'UTC', utcNow)).toBe('today');
    expect(dueGroupInZone(timed, true, 'Asia/Jakarta', utcNow)).toBe('today');
    expect(dueGroupInZone('2026-12-29T10:00:00Z', true, 'Asia/Jakarta', utcNow)).toBe('overdue');
    expect(dueGroupInZone('2026-12-29T10:00:00Z', true, 'UTC', utcNow)).toBe('today');
  });

  it('reads a date-only due date as its UTC day in every zone', () => {
    const dateOnly = '2026-12-29T12:00:00Z';
    expect(dueGroupInZone(dateOnly, false, 'UTC', utcNow)).toBe('today');
    expect(dueGroupInZone(dateOnly, false, 'Asia/Jakarta', utcNow)).toBe('overdue');
    expect(dueGroupInZone('2027-01-05T12:00:00Z', false, 'Asia/Jakarta', utcNow)).toBe('week');
    expect(dueGroupInZone('2027-01-06T12:00:00Z', false, 'Asia/Jakarta', utcNow)).toBe('later');
    expect(dueGroupInZone(null, false, 'UTC', utcNow)).toBe('none');
  });

  it("reads a date picked in the app (the writer's local midnight) in the caller's zone", () => {
    const jakartaMidnight30 = '2026-12-29T17:00:00Z'; // 30 Dec 00:00 in Jakarta
    expect(dueGroupInZone(jakartaMidnight30, false, 'Asia/Jakarta', utcNow)).toBe('today');
    expect(dueGroupInZone('2026-12-28T17:00:00Z', false, 'Asia/Jakarta', utcNow)).toBe('overdue');
  });

  it('validates time zone names', () => {
    expect(isValidTimeZone('Asia/Jakarta')).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
  });
});
