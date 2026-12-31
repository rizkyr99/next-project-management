import 'server-only';
import { db } from '@/db/drizzle';
import { attachment, project } from '@/db/schema';
import { insertActivity } from '@/lib/activity';
import { PLAN_DETAILS } from '@/lib/plans';
import { getWorkspacePlan } from '@/lib/subscription';
import { sniffImageType } from '@/lib/uploads';
import { eq, sum } from 'drizzle-orm';
import { readFirstBytes, removeRefusedFile } from '@/lib/storage';

/** Bytes stored for a workspace's projects, and what the workspace's plan allows. */
export async function workspaceStorage(workspaceId: string): Promise<{ used: number; limit: number }> {
  const [[usage], plan] = await Promise.all([
    db
      .select({ used: sum(attachment.size) })
      .from(attachment)
      .innerJoin(project, eq(project.id, attachment.projectId))
      .where(eq(project.workspaceId, workspaceId)),
    getWorkspacePlan(workspaceId),
  ]);
  return { used: Number(usage?.used ?? 0), limit: PLAN_DETAILS[plan].storageBytes };
}

/** The message when `incoming` more bytes won't fit, or null when they will. */
export async function storageProblem(workspaceId: string, incoming: number): Promise<string | null> {
  const { used, limit } = await workspaceStorage(workspaceId);
  if (used + incoming <= limit) return null;
  return 'This workspace is out of file storage. Delete files you no longer need, or ask the owner to upgrade to Pro.';
}

export interface TaskFileCtx {
  session: { user: { id: string } };
  role: string;
  task: { id: string; title: string };
  project: { id: string };
  workspace: { id: string };
}

/**
 * Records a file already in storage at `key` as listed on the task. Images
 * whose bytes prove their type are kept as that type (so they can show
 * inline); everything else is stored as a plain download. A client's own
 * uploads are visible to the client; the team's start internal.
 */
export async function recordTaskFile(
  ctx: TaskFileCtx,
  file: { id: string; key: string; name: string; size: number },
) {
  const head = await readFirstBytes(file.key, 16);
  const contentType = sniffImageType(head) ?? 'application/octet-stream';
  const [row] = await db
    .insert(attachment)
    .values({
      id: file.id,
      projectId: ctx.project.id,
      taskId: ctx.task.id,
      uploadedById: ctx.session.user.id,
      storageKey: file.key,
      name: file.name,
      contentType,
      size: file.size,
      listed: true,
      clientVisible: ctx.role === 'guest',
    })
    .onConflictDoNothing()
    .returning({ id: attachment.id })
    .catch(async (error) => {
      await removeRefusedFile(error, file.key);
      throw error;
    });
  if (!row) return null;
  await insertActivity({
    workspaceId: ctx.workspace.id,
    actorId: ctx.session.user.id,
    action: 'task.file_added',
    projectId: ctx.project.id,
    taskId: ctx.task.id,
    metadata: { taskTitle: ctx.task.title, fileName: file.name },
  });
  return row;
}
