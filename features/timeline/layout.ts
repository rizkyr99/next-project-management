import { addDays, taskSpan, weekOf, type Scheduled, type Span } from '@/features/calendar/layout';
import { parseDay } from '@/features/tasks/due';

/**
 * Horizontal Timeline / Roadmap layout: pure calendar-day math over local
 * "YYYY-MM-DD" strings so tasks spanning multiple weeks render as continuous
 * bars without timezone or DST drift.
 */

export type TimelineZoom = 'weeks' | 'months';

const DEFAULT_WEEKS: Record<TimelineZoom, number> = {
  weeks: 8,
  months: 16,
};

const MAX_AUTO_WEEKS = 26;

export interface MonthBand {
  key: string;
  label: string;
  startDayIndex: number;
  spanDays: number;
}

export interface TimelineWindow {
  /** First visible day (Monday, inclusive). */
  start: string;
  /** Last visible day (Sunday, inclusive). */
  end: string;
  totalDays: number;
  /** Monday of each visible week. */
  weeks: string[];
  /** Contiguous month header bands covering [start, end]. */
  months: MonthBand[];
  /** 0-based day offset of `today` inside [start, end], or null if outside. */
  todayIndex: number | null;
}

export interface TimelineBar {
  /** Horizontal offset & width as percentages of the timeline track (0–100). */
  leftPct: number;
  widthPct: number;
  start: string;
  end: string;
  durationDays: number;
  clippedLeft: boolean;
  clippedRight: boolean;
}

/** Exact whole-day difference `b - a` using UTC midnight so DST transitions never shift days. */
export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  const utcA = Date.UTC(ay, am - 1, ad);
  const utcB = Date.UTC(by, bm - 1, bd);
  return Math.round((utcB - utcA) / 86_400_000);
}

/** Builds contiguous month header bands across `totalDays` starting at `start`. */
function buildMonthBands(start: string, totalDays: number): MonthBand[] {
  const bands: MonthBand[] = [];
  for (let i = 0; i < totalDays; i++) {
    const d = parseDay(addDays(start, i));
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const prev = bands.at(-1);
    if (prev && prev.key === key) {
      prev.spanDays += 1;
    } else {
      bands.push({
        key,
        label: d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
        startDayIndex: i,
        spanDays: 1,
      });
    }
  }
  return bands;
}

/**
 * Computes the Monday-to-Sunday window shown on the timeline.
 * - Without an explicit `anchor`, auto-fits to the scheduled tasks' earliest
 *   Monday and expands up to 26 weeks if tasks span wider than the default.
 * - With no scheduled tasks, anchors to the week containing `today`.
 */
export function computeTimelineWindow(
  tasks: readonly Scheduled[],
  opts: { zoom: TimelineZoom; anchor?: string | null; today: string },
): TimelineWindow {
  const baseWeeks = DEFAULT_WEEKS[opts.zoom];
  const spans = tasks.map(taskSpan).filter((s): s is Span => s !== null);

  let startMonday: string;
  let weekCount = baseWeeks;

  if (opts.anchor) {
    startMonday = weekOf(opts.anchor)[0];
  } else if (spans.length > 0) {
    let minStart = spans[0].start;
    let maxEnd = spans[0].end;
    for (const s of spans) {
      if (s.start < minStart) minStart = s.start;
      if (s.end > maxEnd) maxEnd = s.end;
    }
    startMonday = weekOf(minStart)[0];
    const neededWeeks = Math.ceil((daysBetween(startMonday, maxEnd) + 1) / 7);
    weekCount = Math.min(MAX_AUTO_WEEKS, Math.max(baseWeeks, neededWeeks));
  } else {
    startMonday = weekOf(opts.today)[0];
  }

  const totalDays = weekCount * 7;
  const end = addDays(startMonday, totalDays - 1);
  const weeks = Array.from({ length: weekCount }, (_, i) => addDays(startMonday, i * 7));
  const months = buildMonthBands(startMonday, totalDays);
  const offset = daysBetween(startMonday, opts.today);
  const todayIndex = offset >= 0 && offset < totalDays ? offset : null;

  return { start: startMonday, end, totalDays, weeks, months, todayIndex };
}

/** Positions a task's horizontal bar within a timeline window, clipping smoothly at window edges. */
export function placeTimelineBar(
  task: Scheduled,
  window: Pick<TimelineWindow, 'start' | 'end' | 'totalDays'>,
): TimelineBar | null {
  const span = taskSpan(task);
  if (!span) return null;
  if (span.end < window.start || span.start > window.end) return null;

  const clippedLeft = span.start < window.start;
  const clippedRight = span.end > window.end;
  const visibleStart = clippedLeft ? window.start : span.start;
  const visibleEnd = clippedRight ? window.end : span.end;

  const startIndex = daysBetween(window.start, visibleStart);
  const visibleDays = daysBetween(visibleStart, visibleEnd) + 1;
  const durationDays = daysBetween(span.start, span.end) + 1;

  return {
    leftPct: (startIndex / window.totalDays) * 100,
    widthPct: (visibleDays / window.totalDays) * 100,
    start: span.start,
    end: span.end,
    durationDays,
    clippedLeft,
    clippedRight,
  };
}

/** "Dec 21, 2026 – Feb 14, 2027" or "Jan 4 – Mar 1, 2027". */
export function timelineRangeLabel(start: string, end: string): string {
  const a = parseDay(start);
  const b = parseDay(end);
  const md = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (a.getFullYear() !== b.getFullYear()) {
    return `${md(a)}, ${a.getFullYear()} – ${md(b)}, ${b.getFullYear()}`;
  }
  return `${md(a)} – ${md(b)}, ${b.getFullYear()}`;
}
