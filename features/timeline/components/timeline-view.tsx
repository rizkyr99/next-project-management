'use client';

import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import { addDays, taskSpan, weekOf } from '@/features/calendar/layout';
import { ChecklistBadge } from '@/features/checklists/components/checklist-badge';
import { statusDotClass, type StatusColor } from '@/features/projects/status-colors';
import { PersonAvatar, type TaskData } from '@/features/tasks/components/task-meta';
import { TaskIdentifier } from '@/features/tasks/components/task-identifier';
import { GroupBySelect, GroupToggle, useTaskGroups } from '@/features/tasks/components/task-groups';
import { dayKey, formatDay, formatDue, isOverdue, parseDay } from '@/features/tasks/due';
import { matchesFilters } from '@/features/tasks/filters';
import { groupTasks } from '@/features/tasks/grouping';
import { usePendingDeletes } from '@/features/tasks/pending-deletes';
import { openTask } from '@/features/tasks/task-link';
import { setUrlParams, useTaskFilters } from '@/features/tasks/use-task-filters';
import { cn } from '@/lib/utils';
import { useUpgrade } from '@/features/billing/components/upgrade';
import { useProjectMilestones } from '@/features/milestones/context';
import { MilestoneMarkers, type MilestoneMarker } from '@/features/milestones/components/milestone-markers';
import { ChartGantt, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, type CSSProperties, type ReactNode } from 'react';
import {
  computeTimelineWindow,
  placeTimelineBar,
  timelineRangeLabel,
  type TimelineWindow,
  type TimelineZoom,
} from '../layout';

export type TimelineTask = TaskData & {
  statusId: string;
  statusName: string;
  statusColor: string | null;
  done: boolean;
};

interface TimelineViewProps {
  currentUserId?: string;
  project?: {
    id: string;
    statuses: { id: string; name: string; color?: string | null; tasks: TaskData[] }[];
  };
}

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Soft bar fills keyed by column colour, keeping dark and light mode readable. */
const BAR_STYLES: Record<StatusColor, string> = {
  gray: 'border-zinc-300 bg-zinc-100 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-100',
  blue: 'border-blue-300 bg-blue-50 text-blue-950 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-100',
  green: 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-100',
  yellow: 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100',
  orange: 'border-orange-300 bg-orange-50 text-orange-950 dark:border-orange-800 dark:bg-orange-950/60 dark:text-orange-100',
  red: 'border-red-300 bg-red-50 text-red-950 dark:border-red-800 dark:bg-red-950/60 dark:text-red-100',
  purple: 'border-violet-300 bg-violet-50 text-violet-950 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-100',
  pink: 'border-pink-300 bg-pink-50 text-pink-950 dark:border-pink-800 dark:bg-pink-950/60 dark:text-pink-100',
};

export function barStyleFor(color: string | null | undefined): string {
  return color && color in BAR_STYLES ? BAR_STYLES[color as StatusColor] : 'border-border bg-card text-foreground';
}

export function useTimelineParams(): { zoom: TimelineZoom; anchor: string | null } {
  const params = useSearchParams();
  const zoom: TimelineZoom = params.get('tzoom') === 'months' ? 'months' : 'weeks';
  const raw = params.get('tstart') ?? '';
  const anchor = DAY_PATTERN.test(raw) && !Number.isNaN(parseDay(raw).getTime()) ? raw : null;
  return { zoom, anchor };
}

/**
 * Horizontal Timeline / Roadmap view: renders scheduled tasks as continuous
 * bars across weeks or months, with optional grouping by column, assignee,
 * priority or due date. Shares URL filters and saved views with the other
 * project layouts.
 */
export function TimelineView({ project, currentUserId = '' }: Readonly<TimelineViewProps>) {
  const { zoom, anchor } = useTimelineParams();
  const { filters, active: filtering, clear: clearFilters } = useTaskFilters();
  const { group, setGroup, isCollapsed, toggle: toggleGroup } = useTaskGroups();
  const hidden = usePendingDeletes();
  const today = dayKey(new Date());

  const statuses = useMemo(() => project?.statuses ?? [], [project]);
  const statusOptions = useMemo(() => statuses.map((s) => ({ id: s.id, name: s.name })), [statuses]);

  const allTasks = useMemo<TimelineTask[]>(() => {
    return statuses.flatMap((s, i) =>
      s.tasks
        .filter((t) => !hidden.has(t.id))
        .map((t) => ({
          ...t,
          statusId: s.id,
          statusName: s.name,
          statusColor: s.color ?? null,
          done: i === statuses.length - 1,
        })),
    );
  }, [statuses, hidden]);

  const visible = useMemo(
    () => (filtering ? allTasks.filter((t) => matchesFilters(t, filters, { currentUserId })) : allTasks),
    [allTasks, filtering, filters, currentUserId],
  );

  const scheduled = useMemo(() => {
    return visible
      .filter((t) => taskSpan(t) !== null)
      .sort((a, b) => {
        const sa = taskSpan(a)!;
        const sb = taskSpan(b)!;
        return sa.start.localeCompare(sb.start) || sa.end.localeCompare(sb.end);
      });
  }, [visible]);

  const unscheduled = useMemo(() => visible.filter((t) => taskSpan(t) === null), [visible]);

  // Dated milestones, with progress over all their tasks (filters don't change it).
  // Only on plans with milestones (a downgraded workspace keeps them, unseen here).
  const milestones = useProjectMilestones();
  const milestonesOn = useUpgrade().canUse('milestones');
  const markers = useMemo<MilestoneMarker[]>(
    () =>
      (milestonesOn ? milestones : []).flatMap((m) => {
        if (!m.dueDate) return [];
        const mine = allTasks.filter((t) => t.milestoneId === m.id);
        return [{ id: m.id, name: m.name, dueDate: m.dueDate, total: mine.length, done: mine.filter((t) => t.done).length }];
      }),
    [milestones, milestonesOn, allTasks],
  );

  const window = useMemo(
    () =>
      computeTimelineWindow(
        [...scheduled, ...markers.map((m) => ({ id: `milestone:${m.id}`, startDate: m.dueDate }))],
        { zoom, anchor, today },
      ),
    [scheduled, markers, zoom, anchor, today],
  );

  const groups = useMemo(
    () => (group ? groupTasks(scheduled, group, { statuses: statusOptions, currentUserId }) : null),
    [group, scheduled, statusOptions, currentUserId],
  );

  if (allTasks.length === 0 && markers.length === 0) {
    return (
      <EmptyState icon={ChartGantt} title='No tasks yet' className='flex-1'>
        Add tasks from the Board view and give them start or due dates to map your roadmap.
      </EmptyState>
    );
  }

  if (visible.length === 0 && markers.length === 0) {
    return (
      <EmptyState
        icon={ChartGantt}
        title='No tasks match these filters'
        className='flex-1'
        action={
          <Button size='sm' variant='outline' onClick={clearFilters}>
            Clear filters
          </Button>
        }>
        Try another assignee, priority or due date, or fewer words.
      </EmptyState>
    );
  }

  const dayWidth = zoom === 'weeks' ? 28 : 14;
  const trackWidth = window.totalDays * dayWidth;
  const stepDays = zoom === 'weeks' ? 14 : 28;
  const rangeTitle = timelineRangeLabel(window.start, window.end);

  const setZoom = (next: TimelineZoom) => setUrlParams({ tzoom: next === 'weeks' ? null : next });
  const step = (dir: -1 | 1) => setUrlParams({ tstart: addDays(window.start, dir * stepDays) });
  const jumpToday = () => setUrlParams({ tstart: weekOf(today)[0] });
  const fitAll = () => setUrlParams({ tstart: null });

  return (
    <div className='flex flex-1 flex-col gap-4 overflow-y-auto p-4'>
      <div className='flex flex-wrap items-center gap-2'>
        <h2 className='mr-auto text-base font-semibold'>{rangeTitle}</h2>
        <GroupBySelect group={group} onChange={setGroup} />
        <div role='group' aria-label='Timeline zoom' className='flex items-center gap-1 rounded-lg bg-secondary p-1'>
          {(['weeks', 'months'] as const).map((z) => (
            <Button
              key={z}
              variant={zoom === z ? 'outline' : 'ghost'}
              size='sm'
              className='h-7'
              aria-pressed={zoom === z}
              onClick={() => setZoom(z)}>
              {z === 'weeks' ? 'Weeks' : 'Months'}
            </Button>
          ))}
        </div>
        {anchor && (
          <Button variant='outline' size='sm' onClick={fitAll}>
            <Maximize2 className='size-3.5' />
            Fit all
          </Button>
        )}
        <Button variant='outline' size='sm' onClick={jumpToday}>
          Today
        </Button>
        <Button variant='ghost' size='icon' aria-label='Previous range' onClick={() => step(-1)}>
          <ChevronLeft />
        </Button>
        <Button variant='ghost' size='icon' aria-label='Next range' onClick={() => step(1)}>
          <ChevronRight />
        </Button>
      </div>

      {scheduled.length === 0 && markers.length === 0 ? (
        <div className='rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground'>
          No tasks have start or due dates yet. Open any task below to schedule it on the timeline.
        </div>
      ) : (
        <div className='overflow-x-auto rounded-lg border bg-card'>
          <div style={{ minWidth: `${264 + trackWidth}px` }}>
            <TimelineHeader window={window} trackWidth={trackWidth} label={`Task (${scheduled.length})`} />

            {markers.length > 0 && (
              <div className='flex border-b bg-muted/15'>
                <div className='sticky left-0 z-10 flex w-64 shrink-0 items-center border-r bg-card px-3 py-2 text-xs font-medium text-muted-foreground'>
                  Milestones ({markers.length})
                </div>
                <div className='relative h-10 flex-1' style={{ width: `${trackWidth}px` }}>
                  <TrackBackdrop window={window} />
                  <MilestoneMarkers window={window} markers={markers} today={today} showNames />
                </div>
              </div>
            )}

            {/* Body rows */}
            {groups
              ? groups.map((g) => (
                  <div key={g.key} role='group' aria-label={g.label}>
                    <div className='flex border-b bg-muted/25'>
                      <div className='sticky left-0 z-10 w-64 shrink-0 border-r bg-muted/40 px-1 py-0.5'>
                        <GroupToggle
                          label={g.label}
                          count={g.tasks.length}
                          collapsed={isCollapsed(g.key)}
                          onToggle={() => toggleGroup(g.key)}
                        />
                      </div>
                      <div className='flex-1' style={{ width: `${trackWidth}px` }} />
                    </div>
                    {!isCollapsed(g.key) &&
                      g.tasks.map((task) => (
                        <TimelineRow
                          key={`${g.key}:${task.id}`}
                          task={task}
                          window={window}
                          trackWidth={trackWidth}
                        />
                      ))}
                  </div>
                ))
              : scheduled.map((task) => (
                  <TimelineRow key={task.id} task={task} window={window} trackWidth={trackWidth} />
                ))}
          </div>
        </div>
      )}

      {unscheduled.length > 0 && (
        <section aria-label='Without dates' className='rounded-lg border bg-card p-3'>
          <h3 className='mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground'>
            Without dates <span className='tabular-nums'>({unscheduled.length})</span>
          </h3>
          <div className='flex flex-wrap gap-1.5'>
            {unscheduled.map((t) => (
              <button
                key={t.id}
                type='button'
                onClick={() => openTask(t.id)}
                className='inline-flex max-w-xs items-center gap-1.5 rounded-md border bg-background px-2 py-1 text-xs hover:bg-muted'>
                <span className={cn('size-2 shrink-0 rounded-full', statusDotClass(t.statusColor))} aria-hidden />
                <TaskIdentifier code={t.identifier} />
                <span className='truncate font-medium'>{t.title}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/**
 * Opens a task: in this page's task sheet, or, with `href`, on its project's
 * page (the workspace timeline has no sheet of its own).
 */
function TaskOpener({
  taskId,
  href,
  className,
  style,
  label,
  children,
}: Readonly<{
  taskId: string;
  href?: string;
  className: string;
  style?: CSSProperties;
  label?: string;
  children: ReactNode;
}>) {
  if (href) {
    return (
      <Link href={href} aria-label={label} style={style} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <button type='button' aria-label={label} onClick={() => openTask(taskId)} style={style} className={className}>
      {children}
    </button>
  );
}

export function TimelineRow({
  task,
  window,
  trackWidth,
  href,
}: Readonly<{
  task: TimelineTask;
  window: TimelineWindow;
  trackWidth: number;
  /** Open the task on its project page instead of this page's sheet. */
  href?: string;
}>) {
  const bar = placeTimelineBar(task, window);
  const span = taskSpan(task)!;
  const late = !task.done && task.dueDate ? isOverdue(task.dueDate, task.dueHasTime) : false;
  const dateText =
    span.start === span.end ? formatDay(span.start) : `${formatDay(span.start)} – ${formatDay(span.end)}`;
  const fullLabel = `${task.title}, ${dateText}, ${task.statusName}${late ? ', overdue' : ''}`;

  return (
    <div className='group flex border-b last:border-b-0 hover:bg-muted/20'>
      {/* Sticky left task metadata cell */}
      <TaskOpener
        taskId={task.id}
        href={href}
        className='sticky left-0 z-10 flex w-64 shrink-0 items-center gap-2 border-r bg-card px-3 py-2 text-left transition-colors group-hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring'>
        <span className={cn('size-2 shrink-0 rounded-full', statusDotClass(task.statusColor))} aria-hidden />
        <span className='min-w-0 flex-1'>
          <span
            className={cn(
              'flex items-center gap-1.5 text-xs font-medium',
              task.done && 'text-muted-foreground line-through',
              late && 'text-destructive',
            )}>
            <TaskIdentifier code={task.identifier} className='text-[10px]' />
            <span className='truncate'>{task.title}</span>
          </span>
          <span className='block truncate text-[11px] text-muted-foreground'>
            {dateText}
            {task.dueDate && task.dueHasTime ? ` · ${formatDue(task.dueDate, true)}` : ''}
          </span>
        </span>
        {task.assignees.length > 0 && (
          <span className='flex shrink-0 -space-x-1.5'>
            {task.assignees.slice(0, 2).map(({ user }) => (
              <PersonAvatar key={user.id} person={user} className='size-5 border border-background' />
            ))}
          </span>
        )}
      </TaskOpener>

      {/* Horizontal bar track */}
      <div className='relative h-12 flex-1' style={{ width: `${trackWidth}px` }}>
        <TrackBackdrop window={window} />

        {/* Task bar */}
        {bar && (
          <TaskOpener
            taskId={task.id}
            href={href}
            label={fullLabel}
            style={{
              left: `${bar.leftPct}%`,
              width: `max(${bar.widthPct}%, 22px)`,
            }}
            className={cn(
              'absolute top-2 z-[5] flex h-8 items-center gap-1.5 truncate border px-2 text-left text-xs font-medium shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-ring',
              bar.clippedLeft ? 'rounded-l-none border-l-0' : 'rounded-l-md',
              bar.clippedRight ? 'rounded-r-none border-r-0' : 'rounded-r-md',
              barStyleFor(task.statusColor),
              task.done && 'opacity-65 line-through',
              late && 'border-destructive text-destructive',
            )}>
            <span className={cn('size-1.5 shrink-0 rounded-full', statusDotClass(task.statusColor))} aria-hidden />
            <span className='truncate'>{task.title}</span>
            {task.checklist && task.checklist.length > 0 && (
              <span className='ml-auto shrink-0 opacity-80'>
                <ChecklistBadge items={task.checklist} />
              </span>
            )}
          </TaskOpener>
        )}
      </div>
    </div>
  );
}

/** Header row: a sticky label cell, then month bands over Monday week columns. */
export function TimelineHeader({
  window,
  trackWidth,
  label,
}: Readonly<{ window: TimelineWindow; trackWidth: number; label: string }>) {
  return (
    <div className='flex border-b bg-muted/40 text-xs font-medium text-muted-foreground'>
      <div className='sticky left-0 z-20 flex w-64 shrink-0 items-end border-r bg-muted/95 px-3 py-2 backdrop-blur'>
        <span>{label}</span>
      </div>
      <div className='relative flex-1' style={{ width: `${trackWidth}px` }}>
        <div className='flex border-b'>
          {window.months.map((m) => (
            <div
              key={m.key}
              style={{ width: `${(m.spanDays / window.totalDays) * 100}%` }}
              className='truncate border-r px-2 py-1 text-[11px] font-semibold text-foreground/80 last:border-r-0'>
              {m.label}
            </div>
          ))}
        </div>
        <div className='flex'>
          {window.weeks.map((weekStart) => {
            const d = parseDay(weekStart);
            const text = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            return (
              <div
                key={weekStart}
                style={{ width: `${(7 / window.totalDays) * 100}%` }}
                className='truncate border-r px-1.5 py-1 text-[11px] last:border-r-0'>
                {text}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** A track's weekly grid lines, weekend shading and today line. */
export function TrackBackdrop({ window }: Readonly<{ window: TimelineWindow }>) {
  return (
    <>
      <div className='pointer-events-none absolute inset-0 flex'>
        {window.weeks.map((weekStart) => (
          <div
            key={weekStart}
            style={{ width: `${(7 / window.totalDays) * 100}%` }}
            className='relative border-r border-border/50 last:border-r-0'>
            <div className='absolute inset-y-0 right-0 bg-muted/25' style={{ width: `${(2 / 7) * 100}%` }} />
          </div>
        ))}
      </div>
      {window.todayIndex !== null && (
        <div
          aria-hidden
          className='pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-primary/70'
          style={{ left: `${((window.todayIndex + 0.5) / window.totalDays) * 100}%` }}
        />
      )}
    </>
  );
}
