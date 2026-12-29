import 'server-only';
import { and, asc, eq, inArray, max, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { db } from '@/db/drizzle';
import { project, task, taskStatus } from '@/db/schema';
import { AuthzError } from '@/lib/authz';
import { batchAssert, isBatchAssertFailure } from '@/lib/batch-guard';
import { MAX_STATUSES_PER_PROJECT } from './schema';

/**
 * Board column (task_status) rules, shared by the board's server actions and
 * the MCP server. Callers authorize the project or column first; these only
 * touch rows of the project they're given. Deleting a column never deletes
 * tasks, it moves them.
 */

type Batch = [BatchItem<'pg'>, ...BatchItem<'pg'>[]];

/** A rule the user broke (as opposed to "not found"); its message is shown as-is. */
export class ColumnRuleError extends Error {}

/**
 * Locks the project's row for the rest of a batch. Column changes that check
 * a count take it first, so two of them run one after the other and the
 * second sees the first's result.
 */
const lockProject = (projectId: string) =>
  db.select({ id: project.id }).from(project).where(eq(project.id, projectId)).for('update');

const columnCount = (projectId: string) =>
  sql`(select count(*) from ${taskStatus} where ${taskStatus.projectId} = ${projectId})`;

/** Runs a column batch, turning a failed in-batch check into `message`. */
async function runColumnBatch<T>(statements: Batch, message: string): Promise<T> {
  try {
    return (await db.batch(statements)) as T;
  } catch (error) {
    if (isBatchAssertFailure(error)) throw new ColumnRuleError(message);
    throw error;
  }
}

export async function addColumn(projectId: string, name: string) {
  // A clear message in the common case; the batch below checks again under the lock.
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(taskStatus)
    .where(eq(taskStatus.projectId, projectId));
  if (count >= MAX_STATUSES_PER_PROJECT) {
    throw new ColumnRuleError(`A project can have at most ${MAX_STATUSES_PER_PROJECT} columns.`);
  }

  // Checked again under the project lock, so two additions can't both pass
  // the cap or take the same order.
  const [, , [created]] = await runColumnBatch<[unknown, unknown, { id: string; name: string; order: number }[]]>(
    [
      lockProject(projectId),
      batchAssert(sql`${columnCount(projectId)} < ${MAX_STATUSES_PER_PROJECT}`),
      db
        .insert(taskStatus)
        .values({
          projectId,
          name,
          order: sql`(select coalesce(max(${taskStatus.order}), 0) + 1 from ${taskStatus} where ${taskStatus.projectId} = ${projectId})`,
        })
        .returning({ id: taskStatus.id, name: taskStatus.name, order: taskStatus.order }),
    ],
    `A project can have at most ${MAX_STATUSES_PER_PROJECT} columns.`,
  );
  return created;
}

/**
 * Persists a new column order. `statusIds` must be exactly the project's
 * columns, so a stale or forged list can't drop or smuggle in columns.
 */
export async function reorderColumns(projectId: string, statusIds: string[]) {
  const existing = await db.select({ id: taskStatus.id }).from(taskStatus).where(eq(taskStatus.projectId, projectId));
  const given = new Set(statusIds);
  if (given.size !== statusIds.length || existing.length !== given.size || existing.some((s) => !given.has(s.id))) {
    throw new ColumnRuleError('The board changed. Refresh and try again.');
  }

  const updates: BatchItem<'pg'>[] = statusIds.map((id, index) =>
    db
      .update(taskStatus)
      .set({ order: index + 1 })
      .where(and(eq(taskStatus.id, id), eq(taskStatus.projectId, projectId))),
  );
  await db.batch(updates as Batch);
}

/** New tasks created without a column land in the default one. Exactly one per project. */
export async function setDefaultColumn(projectId: string, statusId: string) {
  await db.batch([
    db.update(taskStatus).set({ isDefault: false }).where(eq(taskStatus.projectId, projectId)),
    db.update(taskStatus).set({ isDefault: true }).where(eq(taskStatus.id, statusId)),
  ]);
}

/**
 * Deletes a column. Rules:
 * - a project always keeps at least one column;
 * - a column with tasks needs `moveTasksTo`, and its tasks are appended to
 *   that column in the same transaction as the delete;
 * - deleting the default column needs `moveTasksTo`, which becomes the new
 *   default.
 * The task → column FK is NO ACTION, so the database itself refuses to drop a
 * column that still holds tasks.
 */
export async function deleteColumn(
  projectId: string,
  status: { id: string; isDefault: boolean },
  moveTasksTo: string | undefined,
): Promise<{ movedTasks: number }> {
  const columns = await db
    .select({ id: taskStatus.id })
    .from(taskStatus)
    .where(eq(taskStatus.projectId, projectId))
    .orderBy(asc(taskStatus.order));
  if (columns.length <= 1) {
    throw new ColumnRuleError('A project needs at least one column.');
  }

  const tasksInColumn = await db
    .select({ id: task.id })
    .from(task)
    .where(eq(task.statusId, status.id))
    .orderBy(asc(task.order));

  const target = moveTasksTo;
  if (target !== undefined) {
    if (target === status.id || !columns.some((c) => c.id === target)) {
      // Another project's column, or itself.
      throw new AuthzError();
    }
  } else if (tasksInColumn.length > 0) {
    throw new ColumnRuleError("Choose a column to move this column's tasks to.");
  } else if (status.isDefault) {
    throw new ColumnRuleError('Choose a new default column before deleting this one.');
  }

  const statements: BatchItem<'pg'>[] = [];
  if (target !== undefined && tasksInColumn.length > 0) {
    // Append after the target's existing tasks, keeping their relative order.
    const [{ maxOrder }] = await db
      .select({ maxOrder: max(task.order) })
      .from(task)
      .where(eq(task.statusId, target));
    const base = (maxOrder ?? 0) + 1;
    statements.push(
      db
        .update(task)
        .set({
          statusId: target,
          order: sql`case ${task.id} ${sql.join(
            // Explicit cast: untyped parameters in CASE are inferred as text.
            tasksInColumn.map((t, i) => sql`when ${t.id} then ${base + i}::int`),
            sql` `,
          )} end`,
        })
        // Only tasks still in this column of this project: one moved away
        // meanwhile keeps its new place. One that arrived meanwhile isn't
        // listed, so the column delete below fails on the foreign key and the
        // whole batch rolls back.
        .where(
          and(
            inArray(
              task.id,
              tasksInColumn.map((t) => t.id),
            ),
            eq(task.statusId, status.id),
            eq(task.projectId, projectId),
          ),
        ),
    );
  }
  if (status.isDefault && target !== undefined) {
    statements.push(db.update(taskStatus).set({ isDefault: true }).where(eq(taskStatus.id, target)));
  }
  statements.push(db.delete(taskStatus).where(eq(taskStatus.id, status.id)));

  // Under the project lock, so two deletes can't both see two columns and
  // leave none.
  await runColumnBatch(
    [lockProject(projectId), batchAssert(sql`${columnCount(projectId)} > 1`), ...statements],
    'The board changed. Refresh and try again.',
  );
  return { movedTasks: tasksInColumn.length };
}
