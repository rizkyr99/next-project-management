import 'server-only';
import { eq, sql } from 'drizzle-orm';
import { db } from '@/db/drizzle';
import { project } from '@/db/schema';
import { pickUniqueProjectKey } from '@/features/tasks/identifier';

/**
 * Atomically reserves `count` sequential task numbers on `projectId` via a
 * single UPDATE ... RETURNING, returning the first reserved number.
 *
 * Safe under concurrent creates, bulk imports, duplicates, and cross-project moves.
 */
export async function allocateTaskNumbers(projectId: string, count = 1): Promise<number> {
  const [row] = await db
    .update(project)
    .set({ nextTaskNumber: sql`${project.nextTaskNumber} + ${count}` })
    .where(eq(project.id, projectId))
    .returning({ nextTaskNumber: project.nextTaskNumber });

  if (!row) {
    throw new Error('Project not found while allocating task number.');
  }
  return row.nextTaskNumber - count;
}

/** Picks a workspace-unique uppercase key (e.g. "NP", "GC", "SO") for a new project. */
export async function resolveUniqueProjectKey(workspaceId: string, projectName: string): Promise<string> {
  const existing = await db
    .select({ key: project.key })
    .from(project)
    .where(eq(project.workspaceId, workspaceId));

  return pickUniqueProjectKey(
    projectName,
    existing.map((r) => r.key).filter((k): k is string => typeof k === 'string' && k.length > 0),
  );
}
