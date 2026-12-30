import 'server-only';
import { count, eq, sql } from 'drizzle-orm';
import { db } from '@/db/drizzle';
import { milestone, project } from '@/db/schema';
import { batchAssert, isBatchAssertFailure } from '@/lib/batch-guard';
import { MAX_MILESTONES_PER_PROJECT, type MilestoneInfo } from './schema';

export const MILESTONE_LIMIT_MESSAGE = `A project can have up to ${MAX_MILESTONES_PER_PROJECT} milestones.`;

/**
 * Adds a milestone to a project the caller already authorized, keeping the
 * per-project cap. The count is checked again under a lock on the project row
 * in one batch (a transaction), so two creates at once can't both pass it.
 * Returns null when the project is full.
 */
export async function insertMilestone(
  projectId: string,
  name: string,
  dueDate: string | null,
): Promise<MilestoneInfo | null> {
  // A quick answer in the common case; the batch below is what enforces it.
  const [{ total }] = await db.select({ total: count() }).from(milestone).where(eq(milestone.projectId, projectId));
  if (total >= MAX_MILESTONES_PER_PROJECT) return null;

  try {
    const [, , [created]] = await db.batch([
      db.select({ id: project.id }).from(project).where(eq(project.id, projectId)).for('update'),
      batchAssert(
        sql`(select count(*) from ${milestone} where ${milestone.projectId} = ${projectId}) < ${MAX_MILESTONES_PER_PROJECT}`,
      ),
      db
        .insert(milestone)
        .values({ projectId, name, dueDate })
        .returning({ id: milestone.id, name: milestone.name, dueDate: milestone.dueDate }),
    ]);
    return created;
  } catch (error) {
    if (isBatchAssertFailure(error)) return null;
    throw error;
  }
}
