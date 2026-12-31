'use server';

import { and, eq, isNull } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { db } from '@/db/drizzle';
import { workspace } from '@/db/schema';
import { requireWorkspaceMember, toActionError, type ActionResult } from '@/lib/authz';
import { enforceRateLimit } from '@/lib/rate-limit';
import { clearImage, replaceImage, type ImageSlot } from '@/lib/stored-image';
import { workspaceImages } from './workspace-image';

const imageOf = (workspaceId: string): ImageSlot => ({
  paths: workspaceImages,
  ownerId: workspaceId,
  noun: 'image',
  read: async () => {
    const [row] = await db
      .select({ image: workspace.image })
      .from(workspace)
      .where(eq(workspace.id, workspaceId))
      .limit(1);
    return row?.image ?? null;
  },
  swap: async (previous, next) => {
    const updated = await db
      .update(workspace)
      .set({ image: next })
      .where(
        and(eq(workspace.id, workspaceId), previous === null ? isNull(workspace.image) : eq(workspace.image, previous)),
      )
      .returning({ id: workspace.id });
    return updated.length > 0;
  },
});

/** Set the workspace's image (already squared and shrunk in the browser). Owners and admins only. */
export async function uploadWorkspaceImage(
  workspaceId: string,
  form: FormData,
): Promise<ActionResult<{ image: string }>> {
  try {
    const { session, workspace: ws } = await requireWorkspaceMember(workspaceId, { roles: ['owner', 'admin'] });
    await enforceRateLimit('uploads', session.user.id);
    const result = await replaceImage(imageOf(ws.id), form);
    if (result.error === undefined) revalidatePath('/', 'layout');
    return result;
  } catch (error) {
    return toActionError(error, 'Could not save the image.');
  }
}

/** Back to the workspace's first letter. Owners and admins only. */
export async function removeWorkspaceImage(workspaceId: string): Promise<ActionResult> {
  try {
    const { workspace: ws } = await requireWorkspaceMember(workspaceId, { roles: ['owner', 'admin'] });
    const result = await clearImage(imageOf(ws.id));
    if (result.error === undefined) revalidatePath('/', 'layout');
    return result;
  } catch (error) {
    return toActionError(error, 'Could not remove the image.');
  }
}
