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

/**
 * Outlined diamonds on a timeline track, one per dated milestone (project
 * deadlines are the filled ones). Filled green once every task is done, red
 * when the day has passed first. Render inside a `relative` track.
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
  /** Write each name beside its diamond (the project timeline's own row). */
  showNames?: boolean;
}>) {
  return (
    <ul role='list' aria-label='Milestones' className='contents'>
      {markers.map((m) => {
        const place = placeTimelineBar({ id: `milestone:${m.id}`, startDate: m.dueDate }, window);
        if (!place) return null;
        const state = markerState(m, today);
        const label = markerLabel(m, state);
        return (
          <li
            key={m.id}
            title={label}
            className='absolute top-1/2 z-[6] flex -translate-y-1/2 items-center gap-1.5'
            style={{ left: `calc(${place.leftPct + place.widthPct / 2}% - 7px)` }}>
            <span
              aria-hidden
              className={cn(
                'size-3.5 shrink-0 rotate-45 rounded-[2px] border-2',
                state === 'complete' && 'border-emerald-600 bg-emerald-600',
                state === 'late' && 'border-destructive bg-card',
                state === 'open' && 'border-primary bg-card',
              )}
            />
            {showNames && (
              <span
                aria-hidden
                className={cn(
                  'max-w-40 truncate rounded bg-card/90 px-1 text-[11px] font-medium',
                  state === 'late' && 'text-destructive',
                )}>
                {m.name}
              </span>
            )}
            <span className='sr-only'>{label}</span>
          </li>
        );
      })}
    </ul>
  );
}
