'use client';

import { formatDay } from '@/features/tasks/due';
import { placeTimelineBar, type TimelineWindow } from '@/features/timeline/layout';
import { cn } from '@/lib/utils';

export interface MilestoneMarker {
  id: string;
  name: string;
  /** "YYYY-MM-DD" */
  dueDate: string;
  done: number;
  total: number;
}

export type MarkerState = 'open' | 'complete' | 'late';

export function markerState(m: Pick<MilestoneMarker, 'dueDate' | 'done' | 'total'>, today: string): MarkerState {
  if (m.total > 0 && m.done === m.total) return 'complete';
  return m.dueDate < today ? 'late' : 'open';
}

export function markerLabel(m: MilestoneMarker, state: MarkerState): string {
  const progress = m.total === 0 ? 'no tasks' : `${m.done} of ${m.total} done`;
  return `Milestone ${m.name}, due ${formatDay(m.dueDate)}, ${progress}${state === 'late' ? ', late' : ''}`;
}

/** Milestones due the same day share one diamond; its state is the most urgent of theirs. */
export function groupMarkers(markers: MilestoneMarker[], today: string) {
  const byDay = new Map<string, MilestoneMarker[]>();
  for (const m of markers) byDay.set(m.dueDate, [...(byDay.get(m.dueDate) ?? []), m]);
  return [...byDay.entries()].map(([dueDate, list]) => {
    const states = list.map((m) => markerState(m, today));
    const state: MarkerState = states.includes('late')
      ? 'late'
      : states.every((st) => st === 'complete')
        ? 'complete'
        : 'open';
    return { dueDate, list, state, labels: list.map((m, i) => markerLabel(m, states[i])) };
  });
}

/**
 * Outlined diamonds on a timeline track, one per day with dated milestones
 * (project deadlines are the filled ones). Filled green once every task is
 * done, red when the day has passed first. Several on one day share a
 * diamond with a count. Render inside a `relative` track.
 */
export function MilestoneMarkers({
  window,
  markers,
  today,
  showNames = false,
}: Readonly<{
  window: TimelineWindow;
  markers: MilestoneMarker[];
  today: string;
  /** Write the names beside the diamond (the project timeline's own row). */
  showNames?: boolean;
}>) {
  return (
    <ul role='list' aria-label='Milestones' className='contents'>
      {groupMarkers(markers, today).map(({ dueDate, list, state, labels }) => {
        const place = placeTimelineBar({ id: `milestone:${dueDate}`, startDate: dueDate }, window);
        if (!place) return null;
        return (
          <li
            key={dueDate}
            title={labels.join('\n')}
            className='absolute top-1/2 z-[6] flex -translate-y-1/2 items-center gap-1.5'
            style={{ left: `calc(${place.leftPct + place.widthPct / 2}% - 7px)` }}>
            <span className='relative shrink-0' aria-hidden>
              <span
                className={cn(
                  'block size-3.5 rotate-45 rounded-[2px] border-2',
                  state === 'complete' && 'border-emerald-600 bg-emerald-600',
                  state === 'late' && 'border-destructive bg-card',
                  state === 'open' && 'border-primary bg-card',
                )}
              />
              {list.length > 1 && (
                <span className='absolute -top-2.5 -right-2.5 flex size-4 items-center justify-center rounded-full bg-foreground text-[9px] font-semibold text-background tabular-nums'>
                  {list.length}
                </span>
              )}
            </span>
            {showNames && (
              <span
                aria-hidden
                className={cn(
                  'max-w-48 truncate rounded bg-card/90 px-1 text-[11px] font-medium',
                  list.length > 1 && 'ml-1',
                  state === 'late' && 'text-destructive',
                )}>
                {list.map((m) => m.name).join(', ')}
              </span>
            )}
            {labels.map((label) => (
              <span key={label} className='sr-only'>
                {label}
              </span>
            ))}
          </li>
        );
      })}
    </ul>
  );
}
