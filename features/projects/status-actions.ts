'use server';

import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db/drizzle';
import { taskStatus } from '@/db/schema';
import {
  projectPath,
  requireProjectAccess,
  requireStatusAccess,
  toActionError,
  type ActionResult,
} from '@/lib/authz';
import { ColumnRuleError, addColumn, deleteColumn, reorderColumns, setDefaultColumn } from './columns';
import {
  createStatusSchema,
  deleteStatusSchema,
  reorderStatusesSchema,
  setDefaultStatusSchema,
  updateStatusSchema,
} from './schema';

/**
 * Board column (task_status) management. Any member of the workspace can
 * shape the board: deleting a column never deletes tasks, it moves them.
 * The rules live in ./columns, shared with the MCP server.
 */

function columnError(error: unknown, fallback: string) {
  if (error instanceof ColumnRuleError) return { error: error.message };
  return toActionError(error, fallback);
}

function refresh(workspaceSlug: string, projectId: string) {
  revalidatePath(projectPath(workspaceSlug, projectId));
}

export async function createStatus(
  values: z.infer<typeof createStatusSchema>,
): Promise<ActionResult<{ status: { id: string; name: string; order: number } }>> {
  try {
    const input = createStatusSchema.parse(values);
    const ctx = await requireProjectAccess(input.projectId);
    const created = await addColumn(ctx.project.id, input.name);
    refresh(ctx.workspace.slug, ctx.project.id);
    return { status: created };
  } catch (error) {
    return columnError(error, 'Failed to add column.');
  }
}

/** Rename and/or recolor a column. */
export async function updateStatus(
  values: z.infer<typeof updateStatusSchema>,
): Promise<ActionResult> {
  try {
    const input = updateStatusSchema.parse(values);
    const ctx = await requireStatusAccess(input.statusId);

    await db
      .update(taskStatus)
      .set({
        ...(input.name !== undefined && { name: input.name }),
        ...(input.color !== undefined && { color: input.color }),
      })
      .where(eq(taskStatus.id, ctx.status.id));

    refresh(ctx.workspace.slug, ctx.project.id);
    return { success: true };
  } catch (error) {
    return columnError(error, 'Failed to update column.');
  }
}

/** Persists a new column order (exactly the project's columns). */
export async function reorderStatuses(
  values: z.infer<typeof reorderStatusesSchema>,
): Promise<ActionResult> {
  try {
    const input = reorderStatusesSchema.parse(values);
    const ctx = await requireProjectAccess(input.projectId);
    await reorderColumns(ctx.project.id, input.statusIds);
    refresh(ctx.workspace.slug, ctx.project.id);
    return { success: true };
  } catch (error) {
    return columnError(error, 'Failed to reorder columns.');
  }
}

/** New tasks created without a column land in the default one. Exactly one per project. */
export async function setDefaultStatus(
  values: z.infer<typeof setDefaultStatusSchema>,
): Promise<ActionResult> {
  try {
    const input = setDefaultStatusSchema.parse(values);
    const ctx = await requireStatusAccess(input.statusId);
    await setDefaultColumn(ctx.project.id, ctx.status.id);
    refresh(ctx.workspace.slug, ctx.project.id);
    return { success: true };
  } catch (error) {
    return columnError(error, 'Failed to set default column.');
  }
}

/** Deletes a column, moving its tasks (see deleteColumn for the rules). */
export async function deleteStatus(
  values: z.infer<typeof deleteStatusSchema>,
): Promise<ActionResult<{ movedTasks: number }>> {
  try {
    const input = deleteStatusSchema.parse(values);
    const ctx = await requireStatusAccess(input.statusId);
    const result = await deleteColumn(ctx.project.id, ctx.status, input.moveTasksTo);
    refresh(ctx.workspace.slug, ctx.project.id);
    return result;
  } catch (error) {
    return columnError(error, 'Failed to delete column.');
  }
}
