'use server';

import { and, asc, eq, exists, isNull, ne, not } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db/drizzle';
import {
  checklistItem,
  project,
  task,
  taskAssignee,
  taskApproval,
  taskLabel,
} from '@/db/schema';
import { insertActivity } from '@/lib/activity';
import { lockTask } from '@/lib/task-lock';
import { allocateTaskNumbers } from '@/lib/task-number';
import { followQuietly } from '@/lib/followers';
import { projectPath, requireTaskAccess, toActionError, type ActionResult } from '@/lib/authz';
import { enforceRateLimit } from '@/lib/rate-limit';
import { moveTaskToProject, nextOrderInStatus } from './move';

/**
 * I2: duplicating a task, and moving one to another project in the same
 * workspace. Team members only (requireTaskAccess leaves guests out).
 */

const taskIdSchema = z.object({ taskId: z.string().min(1).max(64) });
const moveSchema = taskIdSchema.extend({ projectId: z.string().min(1).max(64) });

const nextOrder = nextOrderInStatus;

/**
 * A copy at the end of the same column, with the description, priority,
 * dates, assignees, labels and checklist (unticked). Comments, files and
 * approvals stay with the original.
 */
export async function duplicateTask(input: { taskId: string }): Promise<ActionResult<{ taskId: string }>> {
  try {
    const { taskId } = taskIdSchema.parse(input);
    const ctx = await requireTaskAccess(taskId);
    await enforceRateLimit('taskCreate', ctx.session.user.id);

    const [[source], assignees, labels, checklist] = await Promise.all([
      db.select().from(task).where(eq(task.id, ctx.task.id)).limit(1),
      db.select({ userId: taskAssignee.userId }).from(taskAssignee).where(eq(taskAssignee.taskId, ctx.task.id)),
      db.select({ labelId: taskLabel.labelId }).from(taskLabel).where(eq(taskLabel.taskId, ctx.task.id)),
      db
        .select({ title: checklistItem.title, position: checklistItem.position })
        .from(checklistItem)
        .where(eq(checklistItem.taskId, ctx.task.id))
        .orderBy(asc(checklistItem.position), asc(checklistItem.createdAt)),
    ]);
    if (!source) return { error: 'That task no longer exists.' };
    // Moved to another project since access was checked: don't copy it here.
    if (source.projectId !== ctx.project.id) return { error: 'That task was just moved. Open it again and retry.' };

    const id = crypto.randomUUID();
    const title = `${source.title} (copy)`.slice(0, 255);
    const number = await allocateTaskNumbers(ctx.project.id, 1);
    await db.batch([
      db.insert(task).values({
        id,
        number,
        title,
        description: source.description,
        priority: source.priority,
        dueDate: source.dueDate,
        dueHasTime: source.dueHasTime,
        startDate: source.startDate,
        internal: source.internal,
        order: await nextOrder(source.statusId),
        projectId: ctx.project.id,
        statusId: source.statusId,
        milestoneId: source.milestoneId,
      }),
      ...(assignees.length ? [db.insert(taskAssignee).values(assignees.map((a) => ({ taskId: id, userId: a.userId })))] : []),
      ...(labels.length ? [db.insert(taskLabel).values(labels.map((l) => ({ taskId: id, labelId: l.labelId })))] : []),
      ...(checklist.length
        ? [db.insert(checklistItem).values(checklist.map((c, i) => ({ taskId: id, title: c.title, done: false, position: i })))]
        : []),
    ]);

    await insertActivity({
      workspaceId: ctx.workspace.id,
      actorId: ctx.session.user.id,
      action: 'task.created',
      projectId: ctx.project.id,
      taskId: id,
      metadata: { taskTitle: title, duplicatedFrom: source.title },
    });
    // The creator and the copied assignees follow the copy (I4).
    await followQuietly(id, [ctx.session.user.id, ...assignees.map((a) => a.userId)]);
    revalidatePath(projectPath(ctx.workspace.slug, ctx.project.id));
    return { taskId: id };
  } catch (error) {
    return toActionError(error, 'Could not duplicate the task.');
  }
}

/** The active projects a task can move to: the rest of its workspace. */
export async function listMoveTargets(input: {
  taskId: string;
}): Promise<ActionResult<{ projects: { id: string; name: string }[] }>> {
  try {
    const { taskId } = taskIdSchema.parse(input);
    const ctx = await requireTaskAccess(taskId);
    const projects = await db
      .select({ id: project.id, name: project.name })
      .from(project)
      .where(and(eq(project.workspaceId, ctx.workspace.id), ne(project.id, ctx.project.id), isNull(project.archivedAt)))
      .orderBy(asc(project.name));
    return { projects };
  } catch (error) {
    return toActionError(error, 'Could not load the projects.');
  }
}

/**
 * Move a task, with its comments, checklist, files, approvals and history, to
 * another active project in the workspace. It lands at the end of the column
 * with the same name there, or else the default column.
 */
export async function moveTask(input: {
  taskId: string;
  projectId: string;
}): Promise<ActionResult<{ projectId: string; projectName: string; column: string }>> {
  try {
    const parsed = moveSchema.parse(input);
    const ctx = await requireTaskAccess(parsed.taskId);
    const moved = await moveTaskToProject(ctx, parsed.projectId, ctx.session.user.id);
    if ('error' in moved) return { error: moved.error };

    revalidatePath(projectPath(ctx.workspace.slug, ctx.project.id));
    revalidatePath(projectPath(ctx.workspace.slug, moved.projectId));
    return { projectId: moved.projectId, projectName: moved.projectName, column: moved.column };
  } catch (error) {
    return toActionError(error, 'Could not move the task.');
  }
}

const internalSchema = taskIdSchema.extend({ internal: z.boolean() });

/**
 * C2: make a task internal (the team's own work, hidden from the project's
 * client guests and share link), or show it to the client again. Team only.
 * A task waiting on the client's approval stays visible: the client couldn't
 * answer it otherwise.
 */
export async function setTaskInternal(input: { taskId: string; internal: boolean }): Promise<ActionResult> {
  try {
    const { taskId, internal } = internalSchema.parse(input);
    const ctx = await requireTaskAccess(taskId);
    if (ctx.task.internal === internal) return { success: true };
    // Lock the row first so a concurrent approval request is serialized with
    // this: a task can't end up internal with a request waiting on the client.
    const pending = exists(
      db
        .select({ id: taskApproval.id })
        .from(taskApproval)
        .where(and(eq(taskApproval.taskId, ctx.task.id), eq(taskApproval.status, 'pending'))),
    );
    const [, changed] = await db.batch([
      lockTask(ctx.task.id),
      db
        .update(task)
        .set({ internal })
        .where(
          and(
            eq(task.id, ctx.task.id),
            eq(task.projectId, ctx.project.id),
            ne(task.internal, internal),
            internal ? not(pending) : undefined,
          ),
        )
        .returning({ id: task.id }),
    ]);
    if (changed.length === 0) {
      if (!internal) return { success: true };
      const [now] = await db.select({ internal: task.internal }).from(task).where(eq(task.id, ctx.task.id));
      if (now?.internal) return { success: true };
      return { error: 'The client is asked to approve this task. Withdraw the request first.' };
    }
    await insertActivity({
      workspaceId: ctx.workspace.id,
      actorId: ctx.session.user.id,
      action: 'task.visibility_changed',
      projectId: ctx.project.id,
      taskId: ctx.task.id,
      metadata: { taskTitle: ctx.task.title, internal: String(internal) },
    });
    revalidatePath(projectPath(ctx.workspace.slug, ctx.project.id));
    return { success: true };
  } catch (error) {
    return toActionError(error, 'Could not change who sees this task.');
  }
}
