'use server';

import { db } from '@/db/drizzle';
import { milestone, task } from '@/db/schema';
import { insertActivity } from '@/lib/activity';
import { type ActionResult, AuthzError, projectPath, requireProjectAccess, requireTaskAccess, toActionError } from '@/lib/authz';
import { planGateProblem } from '@/lib/subscription';
import { and, count, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import type z from 'zod';
import {
  createMilestoneSchema,
  deleteMilestoneSchema,
  MAX_MILESTONES_PER_PROJECT,
  type MilestoneInfo,
  setTaskMilestoneSchema,
  updateMilestoneSchema,
} from './schema';

// Milestones are part of Pro (lib/plans.ts). The team manages them; clients
// (guests) only see them. Every write is scoped to the project it was
// authorized for.

/** The milestone's project, after checking the caller is on its team. */
async function requireMilestoneAccess(milestoneId: string) {
  const [row] = await db
    .select({ id: milestone.id, name: milestone.name, projectId: milestone.projectId })
    .from(milestone)
    .where(eq(milestone.id, milestoneId))
    .limit(1);
  if (!row) throw new AuthzError();
  const ctx = await requireProjectAccess(row.projectId);
  return { ...ctx, milestone: row };
}

export async function createMilestone(
  input: z.input<typeof createMilestoneSchema>,
): Promise<ActionResult<{ milestone: MilestoneInfo }>> {
  try {
    const { projectId, name, dueDate } = createMilestoneSchema.parse(input);
    const ctx = await requireProjectAccess(projectId);
    const gated = await planGateProblem(ctx.workspace.id, 'milestones');
    if (gated) return { error: gated };

    const [{ total }] = await db
      .select({ total: count() })
      .from(milestone)
      .where(eq(milestone.projectId, ctx.project.id));
    if (total >= MAX_MILESTONES_PER_PROJECT) {
      return { error: `A project can have up to ${MAX_MILESTONES_PER_PROJECT} milestones.` };
    }

    const [created] = await db
      .insert(milestone)
      .values({ projectId: ctx.project.id, name, dueDate })
      .returning({ id: milestone.id, name: milestone.name, dueDate: milestone.dueDate });
    revalidatePath(projectPath(ctx.workspace.slug, ctx.project.id));
    return { milestone: created };
  } catch (error) {
    return toActionError(error, 'Couldn’t add the milestone. Please try again.');
  }
}

export async function updateMilestone(input: z.input<typeof updateMilestoneSchema>): Promise<ActionResult> {
  try {
    const { milestoneId, name, dueDate } = updateMilestoneSchema.parse(input);
    const ctx = await requireMilestoneAccess(milestoneId);
    const gated = await planGateProblem(ctx.workspace.id, 'milestones');
    if (gated) return { error: gated };

    const updated = await db
      .update(milestone)
      .set({ name, dueDate })
      .where(and(eq(milestone.id, ctx.milestone.id), eq(milestone.projectId, ctx.project.id)))
      .returning({ id: milestone.id });
    // Deleted by someone else in the meantime.
    if (updated.length === 0) return { error: 'That milestone no longer exists.' };
    revalidatePath(projectPath(ctx.workspace.slug, ctx.project.id));
    return { success: true };
  } catch (error) {
    return toActionError(error, 'Couldn’t save the milestone. Please try again.');
  }
}

/** Its tasks stay where they are, just without a milestone (the foreign key sets null). */
export async function deleteMilestone(input: z.input<typeof deleteMilestoneSchema>): Promise<ActionResult> {
  try {
    const { milestoneId } = deleteMilestoneSchema.parse(input);
    const ctx = await requireMilestoneAccess(milestoneId);
    // Deleting stays allowed on any plan, so a downgraded workspace can tidy up.
    await db
      .delete(milestone)
      .where(and(eq(milestone.id, ctx.milestone.id), eq(milestone.projectId, ctx.project.id)));
    revalidatePath(projectPath(ctx.workspace.slug, ctx.project.id));
    return { success: true };
  } catch (error) {
    return toActionError(error, 'Couldn’t delete the milestone. Please try again.');
  }
}

/** Put a task in one of its project's milestones, or take it out (null). */
export async function setTaskMilestone(input: z.input<typeof setTaskMilestoneSchema>): Promise<ActionResult> {
  try {
    const { taskId, milestoneId } = setTaskMilestoneSchema.parse(input);
    const ctx = await requireTaskAccess(taskId);

    let milestoneName = '';
    if (milestoneId) {
      const gated = await planGateProblem(ctx.workspace.id, 'milestones');
      if (gated) return { error: gated };
      // Only a milestone of the task's own project.
      const [target] = await db
        .select({ name: milestone.name })
        .from(milestone)
        .where(and(eq(milestone.id, milestoneId), eq(milestone.projectId, ctx.project.id)))
        .limit(1);
      if (!target) return { error: 'That milestone no longer exists.' };
      milestoneName = target.name;
    }

    const updated = await db
      .update(task)
      .set({ milestoneId })
      .where(and(eq(task.id, ctx.task.id), eq(task.projectId, ctx.project.id)))
      .returning({ id: task.id });
    // Moved to another project (or deleted) since access was checked.
    if (updated.length === 0) return { error: 'That task was just moved. Open it again and retry.' };
    revalidatePath(projectPath(ctx.workspace.slug, ctx.project.id));

    await insertActivity({
      workspaceId: ctx.workspace.id,
      actorId: ctx.session.user.id,
      action: 'task.milestone_changed',
      projectId: ctx.project.id,
      taskId: ctx.task.id,
      metadata: { taskTitle: ctx.task.title, milestoneName },
    });
    return { success: true };
  } catch (error) {
    return toActionError(error, 'Couldn’t change the milestone. Please try again.');
  }
}
