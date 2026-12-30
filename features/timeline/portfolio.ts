import { taskSpan, type Scheduled, type Span } from '@/features/calendar/layout';
import type { ProjectStatus } from '@/features/projects/details';

/**
 * Workspace timeline: every active project's scheduled tasks on one roadmap,
 * grouped by project. Pure, so the grouping and ordering are unit-tested.
 */

export interface PortfolioProject {
  id: string;
  name: string;
  key: string;
  /** Calendar day ("YYYY-MM-DD"). */
  deadline: string | null;
  status: ProjectStatus | null;
}

export interface PortfolioTask extends Scheduled {
  projectId: string;
  done: boolean;
}

export interface PortfolioGroup<T extends PortfolioTask> {
  project: PortfolioProject;
  /** Scheduled tasks, earliest first. */
  tasks: T[];
  /** From the earliest of its tasks, deadline and milestones to the latest. */
  span: Span | null;
}

function compareSpans(a: Span, b: Span) {
  return a.start.localeCompare(b.start) || a.end.localeCompare(b.end);
}

/**
 * Groups scheduled tasks under their projects. Projects with neither a
 * scheduled task, a deadline nor a dated milestone are left out (nothing to
 * draw); the rest are ordered by when they start, then by name.
 * `milestoneDays` maps a project to its milestones' days.
 */
export function buildPortfolio<T extends PortfolioTask>(
  projects: readonly PortfolioProject[],
  tasks: readonly T[],
  milestoneDays: ReadonlyMap<string, readonly string[]> = new Map(),
): PortfolioGroup<T>[] {
  const byProject = new Map<string, T[]>();
  for (const t of tasks) {
    if (!taskSpan(t)) continue;
    const list = byProject.get(t.projectId);
    if (list) list.push(t);
    else byProject.set(t.projectId, [t]);
  }

  const groups: PortfolioGroup<T>[] = [];
  for (const project of projects) {
    const list = (byProject.get(project.id) ?? []).sort((a, b) => compareSpans(taskSpan(a)!, taskSpan(b)!));
    let start: string | null = null;
    let end: string | null = null;
    for (const t of list) {
      const s = taskSpan(t)!;
      if (!start || s.start < start) start = s.start;
      if (!end || s.end > end) end = s.end;
    }
    // A deadline or milestone day stretches the span like a one-day task.
    for (const day of [project.deadline, ...(milestoneDays.get(project.id) ?? [])]) {
      if (!day) continue;
      if (!start || day < start) start = day;
      if (!end || day > end) end = day;
    }
    if (!start || !end) continue;
    groups.push({ project, tasks: list, span: { start, end } });
  }

  // By start, then name; end dates only break a tie between equal names.
  return groups.sort(
    (a, b) =>
      a.span!.start.localeCompare(b.span!.start) ||
      a.project.name.localeCompare(b.project.name, undefined, { sensitivity: 'base' }) ||
      a.span!.end.localeCompare(b.span!.end),
  );
}

/** What the timeline window has to cover: every task, plus each project's deadline. */
export function portfolioExtent<T extends PortfolioTask>(groups: readonly PortfolioGroup<T>[]): Scheduled[] {
  return groups.flatMap((g) => [
    ...g.tasks,
    ...(g.project.deadline ? [{ id: `deadline:${g.project.id}`, startDate: g.project.deadline }] : []),
  ]);
}
