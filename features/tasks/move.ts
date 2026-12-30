import 'server-only';
import { and, asc, eq, exists, isNull, max, sql } from 'drizzle-orm';
import { db } from '@/db/drizzle';
import { activityLog, attachment, notification, project, task, taskStatus } from '@/db/schema';
import { insertActivity } from '@/lib/activity';
import { allocateTaskNumbers } from '@/lib/task-number';
import { taskHref } from './task-link';

/** The next order at the end of a column. */
export async function nextOrderInStatus(statusId: string) {
  const [{ top }] = await db.select({ top: max(task.order) }).from(task).where(eq(task.statusId, statusId));
  return (top ?? 0) + 1;
}

export interface MovableTask {
  task: { id: string; title: string; statusId: string };
  project: { id: string };
  workspace: { id: string; slug: string };
}

/**
 * Move a task, with its comments, checklist, files, approvals and history, to
 * another active project in the workspace. It lands at the end of the column
 * with the same name there, or else the default column, and gets that
 * project's next number. The caller has checked the actor's access to the
 * task (team only). Shared by the task menu and the MCP server.
 */
export async function moveTaskToProject(
  ctx: MovableTask,
  targetProjectId: string,
  actorId: string,
): Promise<
  { projectId: string; projectName: string; projectKey: string | null; column: string; number: number } | { error: string }
> {
  if (targetProjectId === ctx.project.id) return { error: 'The task is already in that project.' };

  const [[target], [from]] = await Promise.all([
    db
      .select({ id: project.id, name: project.name, key: project.key })
      .from(project)
      .where(and(eq(project.id, targetProjectId), eq(project.workspaceId, ctx.workspace.id), isNull(project.archivedAt)))
      .limit(1),
    db
      .select({ name: project.name, column: taskStatus.name })
      .from(project)
      .innerJoin(taskStatus, eq(taskStatus.id, ctx.task.statusId))
      .where(eq(project.id, ctx.project.id))
      .limit(1),
  ]);
  if (!target) return { error: 'That project isn’t available. Pick another one.' };

  const columns = await db
    .select({ id: taskStatus.id, name: taskStatus.name, isDefault: taskStatus.isDefault })
    .from(taskStatus)
    .where(eq(taskStatus.projectId, target.id))
    .orderBy(asc(taskStatus.order));
  const column =
    columns.find((c) => c.name.trim().toLowerCase() === from?.column.trim().toLowerCase()) ??
    columns.find((c) => c.isDefault) ??
    columns[0];
  if (!column) return { error: 'That project has no columns yet.' };

  const href = taskHref(ctx.workspace.slug, target.id, ctx.task.id);
  // Files, notifications and history follow, so their links keep working;
  // but only if this move is the one that moved the task. If another move
  // got there first, the task update matches nothing, and neither do these.
  const movedHere = and(eq(task.id, ctx.task.id), eq(task.projectId, target.id), eq(task.statusId, column.id));
  const isMoved = exists(db.select({ one: sql`1` }).from(task).where(movedHere));
  const movedNumber = await allocateTaskNumbers(target.id, 1);
  const [updated] = await db.batch([
    db
      .update(task)
      // Milestones belong to a project, so the task leaves its old one behind.
      .set({ projectId: target.id, statusId: column.id, milestoneId: null, order: await nextOrderInStatus(column.id), number: movedNumber })
      .where(and(eq(task.id, ctx.task.id), eq(task.projectId, ctx.project.id)))
      .returning({ id: task.id }),
    db.update(attachment).set({ projectId: target.id }).where(and(eq(attachment.taskId, ctx.task.id), isMoved)),
    db.update(notification).set({ projectId: target.id, href }).where(and(eq(notification.taskId, ctx.task.id), isMoved)),
    db.update(activityLog).set({ projectId: target.id }).where(and(eq(activityLog.taskId, ctx.task.id), isMoved)),
  ]);
  if (updated.length === 0) return { error: 'That task was just moved. Open it again and retry.' };

  await insertActivity({
    workspaceId: ctx.workspace.id,
    actorId,
    action: 'task.moved',
    projectId: target.id,
    taskId: ctx.task.id,
    metadata: { taskTitle: ctx.task.title, fromProject: from?.name ?? '', toProject: target.name },
  });
  return { projectId: target.id, projectName: target.name, projectKey: target.key, column: column.name, number: movedNumber };
}
