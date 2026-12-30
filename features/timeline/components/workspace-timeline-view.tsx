'use client';

import { EmptyState } from '@/components/empty-state';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useUpgrade } from '@/features/billing/components/upgrade';
import { addDays, weekOf } from '@/features/calendar/layout';
import type { LabelInfo } from '@/features/labels/schema';
import { formatDeadline, isPastDeadline, projectStatusConfig } from '@/features/projects/details';
import { ActiveFilterChips, TaskFilterBar } from '@/features/tasks/components/task-filter-bar';
import { dayKey } from '@/features/tasks/due';
import { matchesFilters } from '@/features/tasks/filters';
import { projectHref, taskHref } from '@/features/tasks/task-link';
import { setUrlParams, useTaskFilters } from '@/features/tasks/use-task-filters';
import { cn } from '@/lib/utils';
import { ChartGantt, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useId, useMemo, useState } from 'react';
import { computeTimelineWindow, placeTimelineBar, timelineRangeLabel, type TimelineWindow, type TimelineZoom } from '../layout';
import { buildPortfolio, portfolioExtent, type PortfolioGroup, type PortfolioProject } from '../portfolio';
import { TimelineHeader, TimelineRow, TrackBackdrop, useTimelineParams, type TimelineTask } from './timeline-view';
import { MilestoneMarkers, type MilestoneMarker } from '@/features/milestones/components/milestone-markers';

export type WorkspaceTimelineTask = TimelineTask & { projectId: string };
export type WorkspaceMilestone = MilestoneMarker & { projectId: string };

interface WorkspaceTimelineViewProps {
  /** The plan doesn't include it: nothing was loaded, show the upgrade. */
  locked: boolean;
  workspaceSlug: string;
  currentUserId: string;
  projects: PortfolioProject[];
  tasks: WorkspaceTimelineTask[];
  /** More tasks are scheduled than the page loads; some (done ones first) were left out. */
  truncated: boolean;
  /** Some task has a client approval round: offer the approval filter. */
  showApproval?: boolean;
  /** Dated milestones of these projects, drawn on each project's row. */
  milestones: WorkspaceMilestone[];
  members: { id: string; name: string }[];
  labels: LabelInfo[];
}

const ALL = 'all';

export function WorkspaceTimelineView(props: Readonly<WorkspaceTimelineViewProps>) {
  const { openUpgrade } = useUpgrade();
  if (props.locked) {
    return (
      <div className='m-4 flex flex-col items-start gap-3 rounded-lg border p-8 md:m-8'>
        <ChartGantt className='size-6 text-muted-foreground' aria-hidden />
        <h2 className='text-lg font-semibold'>Every project on one timeline</h2>
        <p className='max-w-[56ch] text-sm text-muted-foreground'>
          See all your active projects side by side, with their tasks and deadlines, so you spot clashes before they
          happen. It’s part of Pro.
        </p>
        <Button onClick={() => openUpgrade('workspaceTimeline')}>See what Pro adds</Button>
      </div>
    );
  }
  return <Portfolio {...props} />;
}

function Portfolio({
  workspaceSlug,
  currentUserId,
  projects,
  tasks,
  truncated,
  showApproval = false,
  milestones,
  members,
  labels,
}: Readonly<WorkspaceTimelineViewProps>) {
  const params = useSearchParams();
  const { zoom, anchor } = useTimelineParams();
  const { filters, active: filtering, clear: clearFilters } = useTaskFilters();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  // A bookmarked project that was since archived or deleted means all projects.
  const rawProject = params.get('project');
  const projectFilter = rawProject && projects.some((p) => p.id === rawProject) ? rawProject : null;
  const hideDone = params.get('done') === 'hide';
  const today = dayKey(new Date());

  const shownProjects = useMemo(
    () => (projectFilter ? projects.filter((p) => p.id === projectFilter) : projects),
    [projects, projectFilter],
  );

  const visible = useMemo(
    () =>
      tasks.filter(
        (t) => !(hideDone && t.done) && (!filtering || matchesFilters(t, filters, { currentUserId })),
      ),
    [tasks, hideDone, filtering, filters, currentUserId],
  );

  // Which projects have scheduled tasks at all, before filters.
  const withTasks = useMemo(() => new Set(tasks.map((t) => t.projectId)), [tasks]);

  const milestonesByProject = useMemo(() => {
    const map = new Map<string, WorkspaceMilestone[]>();
    for (const m of milestones) map.set(m.projectId, [...(map.get(m.projectId) ?? []), m]);
    return map;
  }, [milestones]);
  const milestoneDays = useMemo(
    () => new Map([...milestonesByProject].map(([id, list]) => [id, list.map((m) => m.dueDate)])),
    [milestonesByProject],
  );

  // With a task filter on, projects without a matching task drop out. Hide
  // done drops projects whose tasks are all done, and finished projects, but
  // keeps an open project that only has a deadline.
  const groups = useMemo(() => {
    const all = buildPortfolio(shownProjects, visible, milestoneDays);
    if (filtering) return all.filter((g) => g.tasks.length > 0);
    if (hideDone) {
      return all.filter(
        (g) => g.tasks.length > 0 || (!withTasks.has(g.project.id) && g.project.status !== 'done'),
      );
    }
    return all;
  }, [shownProjects, visible, milestoneDays, filtering, hideDone, withTasks]);


  const window = useMemo(
    () =>
      computeTimelineWindow(
        [
          ...portfolioExtent(groups),
          ...groups.flatMap((g) =>
            (milestonesByProject.get(g.project.id) ?? []).map((m) => ({ id: `milestone:${m.id}`, startDate: m.dueDate })),
          ),
        ],
        { zoom, anchor, today },
      ),
    [groups, milestonesByProject, zoom, anchor, today],
  );

  const toolbar = (
    <Toolbar
      window={window}
      zoom={zoom}
      anchor={anchor}
      today={today}
      projects={projects}
      projectFilter={projectFilter}
      hideDone={hideDone}
      members={members}
      labels={labels}
      currentUserId={currentUserId}
      showApproval={showApproval}
    />
  );

  if (projects.length === 0 || (tasks.length === 0 && milestones.length === 0 && projects.every((p) => !p.deadline))) {
    return (
      <EmptyState icon={ChartGantt} title='Nothing scheduled yet' className='flex-1'>
        Give tasks start or due dates, or set project deadlines, and every project shows up here on one timeline.
      </EmptyState>
    );
  }

  const dayWidth = zoom === 'weeks' ? 28 : 14;
  const trackWidth = window.totalDays * dayWidth;
  const taskCount = groups.reduce((n, g) => n + g.tasks.length, 0);
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className='flex flex-1 flex-col gap-4 overflow-y-auto p-4'>
      {toolbar}
      {truncated && (
        <p role='status' className='rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground'>
          This workspace has more scheduled tasks than the timeline shows at once, so some are left out, finished ones
          first. Each project’s own timeline shows all of its tasks.
        </p>
      )}
      {groups.length === 0 ? (
        <EmptyState
          icon={ChartGantt}
          title='No tasks match these filters'
          className='flex-1'
          action={
            <Button
              size='sm'
              variant='outline'
              onClick={() => {
                clearFilters();
                setUrlParams({ project: null, done: null });
              }}>
              Clear filters
            </Button>
          }>
          Try another project, assignee, label or priority.
        </EmptyState>
      ) : (
        <div className='overflow-x-auto rounded-lg border bg-card'>
          <div style={{ minWidth: `${264 + trackWidth}px` }}>
            <TimelineHeader
              window={window}
              trackWidth={trackWidth}
              label={`${groups.length} ${groups.length === 1 ? 'project' : 'projects'} · ${taskCount} ${taskCount === 1 ? 'task' : 'tasks'}`}
            />
            {groups.map((g) => (
              <div key={g.project.id} role='group' aria-label={g.project.name}>
                <ProjectRow
                  group={g}
                  window={window}
                  trackWidth={trackWidth}
                  workspaceSlug={workspaceSlug}
                  milestones={milestonesByProject.get(g.project.id) ?? []}
                  today={today}
                  collapsed={collapsed.has(g.project.id)}
                  onToggle={() => toggle(g.project.id)}
                />
                {!collapsed.has(g.project.id) &&
                  g.tasks.map((task) => (
                    <TimelineRow
                      key={task.id}
                      task={task}
                      window={window}
                      trackWidth={trackWidth}
                      href={taskHref(workspaceSlug, task.projectId, task.id)}
                    />
                  ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Toolbar({
  window,
  zoom,
  anchor,
  today,
  projects,
  projectFilter,
  hideDone,
  members,
  labels,
  currentUserId,
  showApproval,
}: Readonly<{
  window: TimelineWindow;
  zoom: TimelineZoom;
  anchor: string | null;
  today: string;
  projects: PortfolioProject[];
  projectFilter: string | null;
  hideDone: boolean;
  members: { id: string; name: string }[];
  labels: LabelInfo[];
  currentUserId: string;
  showApproval: boolean;
}>) {
  const projectLabelId = useId();
  const stepDays = zoom === 'weeks' ? 14 : 28;
  return (
    <div className='flex flex-col gap-2'>
      <div className='flex flex-wrap items-center gap-2'>
        <h2 className='mr-auto text-base font-semibold'>{timelineRangeLabel(window.start, window.end)}</h2>
        <div className='flex items-center gap-2 text-sm'>
          <span className='text-muted-foreground' id={projectLabelId}>
            Project
          </span>
          <Select
            value={projectFilter ?? ALL}
            onValueChange={(v) => setUrlParams({ project: v === ALL ? null : v })}>
            <SelectTrigger size='sm' className='h-8 w-40' aria-labelledby={projectLabelId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All projects</SelectItem>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          variant={hideDone ? 'secondary' : 'outline'}
          size='sm'
          aria-pressed={hideDone}
          onClick={() => setUrlParams({ done: hideDone ? null : 'hide' })}>
          Hide done
        </Button>
        <div role='group' aria-label='Timeline zoom' className='flex items-center gap-1 rounded-lg bg-secondary p-1'>
          {(['weeks', 'months'] as const).map((z) => (
            <Button
              key={z}
              variant={zoom === z ? 'outline' : 'ghost'}
              size='sm'
              className='h-7'
              aria-pressed={zoom === z}
              onClick={() => setUrlParams({ tzoom: z === 'weeks' ? null : z })}>
              {z === 'weeks' ? 'Weeks' : 'Months'}
            </Button>
          ))}
        </div>
        {anchor && (
          <Button variant='outline' size='sm' onClick={() => setUrlParams({ tstart: null })}>
            <Maximize2 className='size-3.5' />
            Fit all
          </Button>
        )}
        <Button variant='outline' size='sm' onClick={() => setUrlParams({ tstart: weekOf(today)[0] })}>
          Today
        </Button>
        <Button
          variant='ghost'
          size='icon'
          aria-label='Previous range'
          onClick={() => setUrlParams({ tstart: addDays(window.start, -stepDays) })}>
          <ChevronLeft />
        </Button>
        <Button
          variant='ghost'
          size='icon'
          aria-label='Next range'
          onClick={() => setUrlParams({ tstart: addDays(window.start, stepDays) })}>
          <ChevronRight />
        </Button>
      </div>
      <div className='flex flex-wrap items-center justify-end gap-2'>
        <TaskFilterBar members={members} currentUserId={currentUserId} labels={labels} showApproval={showApproval} />
      </div>
      <ActiveFilterChips members={members} labels={labels} />
    </div>
  );
}

/** A project's heading row: folds its tasks, links to it, and draws its span and deadline. */
function ProjectRow({
  group,
  window,
  trackWidth,
  workspaceSlug,
  milestones,
  today,
  collapsed,
  onToggle,
}: Readonly<{
  group: PortfolioGroup<WorkspaceTimelineTask>;
  window: TimelineWindow;
  trackWidth: number;
  workspaceSlug: string;
  milestones: WorkspaceMilestone[];
  today: string;
  collapsed: boolean;
  onToggle: () => void;
}>) {
  const { project, tasks, span } = group;
  const health = project.status ? projectStatusConfig[project.status] : null;
  const late = isPastDeadline(project.deadline, project.status);
  // The span's last day as a local noon, which taskSpan reads back as that same day.
  const summary = span
    ? placeTimelineBar({ id: project.id, startDate: span.start, dueDate: `${span.end}T12:00:00` }, window)
    : null;
  const deadline = project.deadline
    ? placeTimelineBar({ id: `deadline:${project.id}`, startDate: project.deadline }, window)
    : null;
  const deadlineText = project.deadline ? `Due ${formatDeadline(project.deadline)}` : 'No deadline';

  return (
    <div className='flex border-b bg-muted/25'>
      <div className='sticky left-0 z-10 flex w-64 shrink-0 items-center gap-1 border-r bg-muted/60 px-1 py-1 backdrop-blur'>
        <button
          type='button'
          aria-expanded={!collapsed}
          aria-label={`${collapsed ? 'Show' : 'Hide'} ${project.name} tasks`}
          onClick={onToggle}
          className='rounded-md p-1 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring'>
          <ChevronRight className={cn('size-4 transition-transform', !collapsed && 'rotate-90')} aria-hidden />
        </button>
        <Link
          href={projectHref(workspaceSlug, project.id)}
          className='min-w-0 flex-1 rounded-md px-1 py-0.5 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring'>
          <span className='flex items-center gap-1.5 text-sm font-semibold'>
            {health && <span className={cn('size-2 shrink-0 rounded-full', health.dot)} title={health.label} aria-hidden />}
            <span className='truncate'>{project.name}</span>
            <span className='shrink-0 text-xs font-normal text-muted-foreground tabular-nums'>{tasks.length}</span>
          </span>
          <span className={cn('block truncate text-[11px] text-muted-foreground', late && 'text-destructive')}>
            {health ? `${health.label} · ` : ''}
            {deadlineText}
            {late ? ', past deadline' : ''}
          </span>
        </Link>
      </div>
      <div className='relative h-12 flex-1' style={{ width: `${trackWidth}px` }}>
        <TrackBackdrop window={window} />
        {summary && (
          <div
            aria-hidden
            className={cn(
              'absolute top-5 h-2 bg-foreground/25',
              summary.clippedLeft ? 'rounded-l-none' : 'rounded-l-full',
              summary.clippedRight ? 'rounded-r-none' : 'rounded-r-full',
            )}
            style={{ left: `${summary.leftPct}%`, width: `max(${summary.widthPct}%, 8px)` }}
          />
        )}
        {deadline && (
          <div
            className='absolute top-3.5 z-[6] -ml-2.5 flex size-5 rotate-45 items-center justify-center'
            style={{ left: `${deadline.leftPct + deadline.widthPct / 2}%` }}
            title={deadlineText}>
            <span className={cn('size-3.5 rounded-[2px] border-2 border-card', late ? 'bg-destructive' : 'bg-primary')} />
            <span className='sr-only'>{deadlineText}</span>
          </div>
        )}
        <MilestoneMarkers window={window} markers={milestones} today={today} />
      </div>
    </div>
  );
}
