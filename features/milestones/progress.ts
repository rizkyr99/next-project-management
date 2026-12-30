import type { MilestoneInfo } from './schema';

export interface MilestoneTask {
  id: string;
  milestoneId?: string | null;
  /** In the project's last column. */
  done: boolean;
}

export interface MilestoneProgress<T extends MilestoneTask> {
  milestone: MilestoneInfo;
  tasks: T[];
  done: number;
  total: number;
  /** Every task is done (and there is at least one). */
  complete: boolean;
  /** Its day has passed and it isn't complete. */
  late: boolean;
}

/**
 * Each milestone with its tasks and how many are done, in date order
 * (undated ones last, by name). `today` is a "YYYY-MM-DD" day.
 */
export function milestoneProgress<T extends MilestoneTask>(
  milestones: MilestoneInfo[],
  tasks: T[],
  today: string,
): MilestoneProgress<T>[] {
  const byMilestone = new Map<string, T[]>();
  for (const t of tasks) {
    if (!t.milestoneId) continue;
    byMilestone.set(t.milestoneId, [...(byMilestone.get(t.milestoneId) ?? []), t]);
  }
  return [...milestones]
    .sort(compareMilestones)
    .map((milestone) => {
      const list = byMilestone.get(milestone.id) ?? [];
      const done = list.filter((t) => t.done).length;
      const complete = list.length > 0 && done === list.length;
      return {
        milestone,
        tasks: list,
        done,
        total: list.length,
        complete,
        late: !complete && milestone.dueDate !== null && milestone.dueDate < today,
      };
    });
}

/** Dated milestones first, soonest first; then undated ones by name. */
export function compareMilestones(a: MilestoneInfo, b: MilestoneInfo): number {
  if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
  if (a.dueDate && !b.dueDate) return -1;
  if (!a.dueDate && b.dueDate) return 1;
  return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
}

