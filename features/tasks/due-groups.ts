import { PRIORITY_RANK, type Priority } from './priority';

/**
 * Group tasks by when they're due, for "My tasks": what's late, what's for
 * today, the rest of this week, later, and undated. Calendar days in the
 * viewer's time zone (the same rules as the board's due-date filter), so a
 * DST change doesn't shift a task between groups.
 */
export const DUE_GROUPS = [
  { key: 'overdue', label: 'Overdue' },
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Next 7 days' },
  { key: 'later', label: 'Later' },
  { key: 'none', label: 'No due date' },
  // Finished work (in its project's last column), whatever its date said.
  { key: 'done', label: 'Done' },
] as const;

export type DueGroupKey = (typeof DUE_GROUPS)[number]['key'];

type Dated = { dueDate: Date | string | null; priority: Priority; done?: boolean };


export function dueGroup(dueDate: Date | string | null, now = new Date()): DueGroupKey {
  if (!dueDate) return 'none';
  const due = new Date(dueDate);
  const day = (offset: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  if (due < day(0)) return 'overdue';
  if (due < day(1)) return 'today';
  if (due < day(7)) return 'week';
  return 'later';
}

/** Non-empty groups in order; within each, earliest first, then highest priority. */
export function groupByDue<T extends Dated>(tasks: T[], now = new Date()) {
  const byKey = new Map<DueGroupKey, T[]>();
  for (const task of tasks) {
    const key = task.done ? 'done' : dueGroup(task.dueDate, now);
    byKey.set(key, [...(byKey.get(key) ?? []), task]);
  }
  return DUE_GROUPS.filter((g) => byKey.has(g.key)).map((g) => ({
    ...g,
    tasks: byKey.get(g.key)!.sort(
      (a, b) =>
        (a.dueDate ? new Date(a.dueDate).getTime() : Infinity) - (b.dueDate ? new Date(b.dueDate).getTime() : Infinity) ||
        PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority],
    ),
  }));
}

type InProject = Dated & { projectId: string; projectName: string };

/**
 * D3: "My tasks" by project instead: projects A–Z, and within each, open work
 * by due date (as above), then finished work.
 */
export function groupByProject<T extends InProject>(tasks: T[]) {
  const byProject = new Map<string, T[]>();
  for (const task of tasks) byProject.set(task.projectId, [...(byProject.get(task.projectId) ?? []), task]);
  const due = (t: T) => (t.dueDate ? new Date(t.dueDate).getTime() : Infinity);
  return [...byProject.entries()]
    .map(([key, list]) => ({
      key,
      label: list[0].projectName,
      tasks: list.sort(
        (a, b) =>
          Number(Boolean(a.done)) - Number(Boolean(b.done)) ||
          due(a) - due(b) ||
          PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority],
      ),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
}

/** A calendar day ("YYYY-MM-DD") as seen in `timeZone`. Throws on an unknown zone. */
function dayInZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/** True when `timeZone` is an IANA zone this runtime knows ("Asia/Jakarta", "UTC"). */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    dayInZone(new Date(0), timeZone);
    return true;
  } catch {
    return false;
  }
}

/**
 * `dueGroup` for a server without the viewer's clock (the MCP server): the
 * same buckets, by calendar day in `timeZone`. A date-only due date set in
 * the app is the writer's local midnight, read in the viewer's zone as the
 * app does; one set through MCP is 12:00 UTC on that day, so an instant at
 * exactly noon UTC keeps its UTC day (in zones 12+ hours from UTC, noon UTC
 * falls on another local day).
 */
export function dueGroupInZone(
  dueDate: Date | string | null,
  dueHasTime: boolean,
  timeZone: string,
  now = new Date(),
): Exclude<DueGroupKey, 'done'> {
  if (!dueDate) return 'none';
  const due = new Date(dueDate);
  const noonUtc = due.getUTCHours() === 12 && due.getUTCMinutes() === 0 && due.getUTCSeconds() === 0 && due.getUTCMilliseconds() === 0;
  const dueDay = !dueHasTime && noonUtc ? due.toISOString().slice(0, 10) : dayInZone(due, timeZone);
  const today = dayInZone(now, timeZone);
  const days = (Date.parse(`${dueDay}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000;
  if (days < 0) return 'overdue';
  if (days < 1) return 'today';
  if (days < 7) return 'week';
  return 'later';
}
