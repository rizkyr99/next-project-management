import { describe, expect, it } from 'vitest';
import {
  computeTimelineWindow,
  daysBetween,
  placeTimelineBar,
  timelineRangeLabel,
} from '@/features/timeline/layout';

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d);

describe('daysBetween', () => {
  it('counts exact calendar days across months, years and DST changes', () => {
    expect(daysBetween('2026-12-25', '2026-12-25')).toBe(0);
    expect(daysBetween('2026-12-25', '2027-01-01')).toBe(7);
    expect(daysBetween('2026-03-07', '2026-03-14')).toBe(7);
    expect(daysBetween('2027-02-11', '2026-12-25')).toBe(-48);
  });
});

describe('computeTimelineWindow', () => {
  it('auto-fits to the earliest scheduled task Monday and expands for longer roadmaps', () => {
    const win = computeTimelineWindow(
      [
        { id: 'a', startDate: '2026-12-25', dueDate: at(2027, 1, 14) },
        { id: 'b', startDate: '2027-01-15', dueDate: at(2027, 3, 25) },
      ],
      { zoom: 'weeks', today: '2026-12-23' },
    );
    // Dec 25, 2026 is Friday -> Monday is Dec 21, 2026.
    expect(win.start).toBe('2026-12-21');
    // Dec 21 -> Mar 25 spans 95 days -> 14 weeks (expanded past default 8).
    expect(win.weeks).toHaveLength(14);
    expect(win.totalDays).toBe(98);
    expect(win.todayIndex).toBe(2); // Dec 23 is 2 days after Dec 21
    expect(win.months.map((m) => m.key)).toEqual(['2026-12', '2027-01', '2027-02', '2027-03']);
    expect(win.months.reduce((sum, m) => sum + m.spanDays, 0)).toBe(win.totalDays);
  });

  it('falls back to the week of today when nothing is scheduled', () => {
    const win = computeTimelineWindow([{ id: 'u' }], { zoom: 'weeks', today: '2026-12-23' });
    expect(win.start).toBe('2026-12-21');
    expect(win.weeks).toHaveLength(8);
    expect(win.todayIndex).toBe(2);
  });

  it('honours an explicit anchor and clamps todayIndex to null when outside the window', () => {
    const win = computeTimelineWindow([], { zoom: 'months', anchor: '2027-04-03', today: '2026-12-23' });
    expect(win.start).toBe('2027-03-29'); // Monday of Apr 3, 2027
    expect(win.weeks).toHaveLength(16);
    expect(win.todayIndex).toBeNull();
  });
});

describe('placeTimelineBar', () => {
  const win = { start: '2026-12-21', end: '2027-02-14', totalDays: 56 };

  it('places an in-window task with accurate percentages and duration', () => {
    const bar = placeTimelineBar({ id: 't1', startDate: '2026-12-28', dueDate: at(2027, 1, 3) }, win);
    expect(bar).not.toBeNull();
    expect(bar!.leftPct).toBeCloseTo((7 / 56) * 100);
    expect(bar!.widthPct).toBeCloseTo((7 / 56) * 100);
    expect(bar!.durationDays).toBe(7);
    expect(bar!.clippedLeft).toBe(false);
    expect(bar!.clippedRight).toBe(false);
  });

  it('clips bars extending beyond window edges and returns null for outside or undated tasks', () => {
    const clipped = placeTimelineBar({ id: 't2', startDate: '2026-12-10', dueDate: at(2027, 3, 1) }, win);
    expect(clipped).toMatchObject({ leftPct: 0, widthPct: 100, clippedLeft: true, clippedRight: true });

    expect(placeTimelineBar({ id: 'before', startDate: '2026-11-01', dueDate: at(2026, 11, 10) }, win)).toBeNull();
    expect(placeTimelineBar({ id: 'undated' }, win)).toBeNull();
  });
});

describe('timelineRangeLabel', () => {
  it('formats same-year and cross-year spans cleanly', () => {
    expect(timelineRangeLabel('2026-12-21', '2027-02-14')).toBe('Dec 21, 2026 – Feb 14, 2027');
    expect(timelineRangeLabel('2027-01-04', '2027-03-01')).toBe('Jan 4 – Mar 1, 2027');
  });
});
