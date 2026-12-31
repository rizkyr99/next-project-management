'use server';


import { db } from '@/db/drizzle';
import { attachment, member, project, workspace, projectFavorite } from '@/db/schema';
import { insertActivity } from '@/lib/activity';
import { and, eq, isNotNull, isNull, ne } from 'drizzle-orm';
import z from 'zod';
import { archiveProjectSchema, createProjectSchema, deleteProjectSchema, updateProjectSchema } from './schema';
import type { ProjectStatus } from './details';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { deleteFiles } from '@/lib/storage';
import { generateShareToken } from './share-token';
import { requireProjectAccess, requireSession, runAction, toActionError, type ActionResult } from '@/lib/authz';
import { planGateProblem } from '@/lib/subscription';
import { createProjectInWorkspace } from './create';

export async function createProject(
  values: z.infer<typeof createProjectSchema>,
) {
  return runAction('Failed to create project.', async () => {
    const session = await requireSession();

    const parsed = createProjectSchema.safeParse(values);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? 'Invalid project details.' };
    }
    const { name, description, workspaceSlug, templateId, startDate } = parsed.data;
    const userId = session.user.id;

    const [membership] = await db
      .select({ workspaceId: workspace.id })
      .from(workspace)
      .innerJoin(member, eq(member.workspaceId, workspace.id))
      // Clients (guests) only see the projects shared with them; they can't add any.
      .where(and(eq(workspace.slug, workspaceSlug), eq(member.userId, userId), ne(member.role, 'guest')))
      .limit(1);

    if (!membership) {
      return { error: 'Workspace not found.' };
    }

    const created = await createProjectInWorkspace({
      workspaceId: membership.workspaceId,
      actorId: userId,
      name,
      description,
      templateId,
      startDate,
      timeZone: parsed.data.timeZone,
    });
    if ('error' in created) return { error: created.error };
    const newProject = created.project;

    revalidatePath(`/workspaces/${workspaceSlug}`, 'layout');

    return { project: newProject };
  });
}

/** Rename or re-describe a project. Any member of its workspace may do this. */
export async function updateProject(
  values: z.input<typeof updateProjectSchema>,
): Promise<
  ActionResult<{
    project: {
      id: string;
      name: string;
      description: string | null;
      clientName: string | null;
      deadline: string | null;
      status: ProjectStatus | null;
    };
  }>
> {
  try {
    const input = updateProjectSchema.parse(values);
    const ctx = await requireProjectAccess(input.projectId);

    const description = input.description ? input.description : null;
    const [updated] = await db
      .update(project)
      .set({
        name: input.name,
        description,
        ...(input.clientName !== undefined && { clientName: input.clientName }),
        ...(input.deadline !== undefined && { deadline: input.deadline }),
        ...(input.status !== undefined && { status: input.status }),
      })
      .where(eq(project.id, ctx.project.id))
      .returning({
        id: project.id,
        name: project.name,
        description: project.description,
        clientName: project.clientName,
        deadline: project.deadline,
        status: project.status,
      });

    if (input.name !== ctx.project.name) {
      await insertActivity({
        workspaceId: ctx.workspace.id,
        actorId: ctx.session.user.id,
        action: 'project.updated',
        projectId: ctx.project.id,
        metadata: { from: ctx.project.name, to: input.name },
      });
    }

    // The layout renders the sidebar and the page renders the header, so
    // refresh both.
    revalidatePath(`/workspaces/${ctx.workspace.slug}`, 'layout');
    return { project: updated };
  } catch (error) {
    return toActionError(error, 'Failed to update project.');
  }
}

/**
 * Archive a finished project, or bring it back. Archived projects leave the
 * sidebar, the home page and My tasks, and stop sending due-date reminders,
 * but keep everything and stay searchable. Any member may (it's reversible).
 */
export async function setProjectArchived(values: z.infer<typeof archiveProjectSchema>): Promise<ActionResult> {
  try {
    const input = archiveProjectSchema.parse(values);
    const ctx = await requireProjectAccess(input.projectId);
    const [changed] = await db
      .update(project)
      .set({ archivedAt: input.archived ? new Date() : null })
      .where(
        and(
          eq(project.id, ctx.project.id),
          input.archived ? isNull(project.archivedAt) : isNotNull(project.archivedAt),
        ),
      )
      .returning({ id: project.id });
    // Already in that state (a double click, or another member got there first).
    if (!changed) return { success: true };

    await insertActivity({
      workspaceId: ctx.workspace.id,
      actorId: ctx.session.user.id,
      action: input.archived ? 'project.archived' : 'project.restored',
      projectId: ctx.project.id,
      metadata: { projectName: ctx.project.name },
    });
    revalidatePath(`/workspaces/${ctx.workspace.slug}`, 'layout');
    return { success: true };
  } catch (error) {
    return toActionError(error, archiveErrorMessage(values));
  }
}

const shareLinkSchema = z.object({ projectId: z.uuid(), action: z.enum(['enable', 'replace', 'disable']) });

/**
 * C4: turns a project's read-only share link on (keeping the current link if
 * there is one), replaces it (the old link stops working), or turns it off.
 * Owners and admins only: it shows the board to anyone with the link.
 */
export async function setProjectShareLink(
  values: z.infer<typeof shareLinkSchema>,
): Promise<ActionResult<{ token: string | null }>> {
  try {
    const input = shareLinkSchema.parse(values);
    const ctx = await requireProjectAccess(input.projectId, { roles: ['owner', 'admin'] });
    const [current] = await db
      .select({ token: project.shareToken })
      .from(project)
      .where(eq(project.id, ctx.project.id));
    if (input.action === 'enable' && current?.token) return { token: current.token };
    if (input.action === 'disable' && !current?.token) return { token: null };
    // Turning a link off is always allowed; making one is Pro.
    if (input.action !== 'disable') {
      const gated = await planGateProblem(ctx.workspace.id, 'shareLinks');
      if (gated) return { error: gated };
    }

    const token = input.action === 'disable' ? null : generateShareToken();
    await db.update(project).set({ shareToken: token }).where(eq(project.id, ctx.project.id));
    await insertActivity({
      workspaceId: ctx.workspace.id,
      actorId: ctx.session.user.id,
      action: token ? 'project.share_link_created' : 'project.share_link_disabled',
      projectId: ctx.project.id,
      metadata: { projectName: ctx.project.name },
    });
    revalidatePath(`/workspaces/${ctx.workspace.slug}/projects/${ctx.project.id}`);
    return { token };
  } catch (error) {
    return toActionError(error, 'Could not change the share link.');
  }
}

function archiveErrorMessage(values: { archived?: unknown }) {
  return values?.archived === false ? 'Could not restore the project.' : 'Could not archive the project.';
}

/**
 * Permanently deletes a project and, by cascade, its columns, tasks,
 * comments and call state, and then its uploaded files from storage. Activity entries stay (project_id is set to
 * null) so the workspace history survives. Owners and admins only.
 */
export async function deleteProject(
  values: z.infer<typeof deleteProjectSchema>,
): Promise<ActionResult> {
  let next: string;
  let slug: string;
  try {
    const input = deleteProjectSchema.parse(values);
    const ctx = await requireProjectAccess(input.projectId, { roles: ['owner', 'admin'] });
    slug = ctx.workspace.slug;

    // One transaction: the files' storage keys go with their rows. The project
    // is locked first, so an upload finishing now is either in that list or
    // refused (and then removes its own file, see removeRefusedFile).
    const [, files, [deleted]] = await db.batch([
      db.select({ id: project.id }).from(project).where(eq(project.id, ctx.project.id)).for('update'),
      db
        .delete(attachment)
        .where(eq(attachment.projectId, ctx.project.id))
        .returning({ storageKey: attachment.storageKey }),
      db.delete(project).where(eq(project.id, ctx.project.id)).returning({ archivedAt: project.archivedAt }),
    ]);
    if (files.length > 0) {
      after(() =>
        deleteFiles(files.map((f) => f.storageKey)).catch((error) =>
          console.error('[projects] storage delete failed:', error),
        ),
      );
    }
    // An archived project was most likely deleted from the Archived page: stay there.
    next = deleted?.archivedAt ? `/workspaces/${slug}/archived` : `/workspaces/${slug}`;

    await insertActivity({
      workspaceId: ctx.workspace.id,
      actorId: ctx.session.user.id,
      action: 'project.deleted',
      metadata: { projectName: ctx.project.name },
    });
  } catch (error) {
    return toActionError(error, 'Failed to delete project.');
  }

  revalidatePath(`/workspaces/${slug}`, 'layout');
  redirect(next);
}

const favoriteSchema = z.object({ projectId: z.uuid(), favorite: z.boolean() });

/** Star or unstar a project for myself: starred ones sit at the top of my sidebar. */
export async function setProjectFavorite(projectId: string, favorite: boolean): Promise<ActionResult> {
  try {
    const input = favoriteSchema.parse({ projectId, favorite });
    const ctx = await requireProjectAccess(input.projectId);
    const userId = ctx.session.user.id;
    if (input.favorite) {
      await db.insert(projectFavorite).values({ userId, projectId: ctx.project.id }).onConflictDoNothing();
    } else {
      await db
        .delete(projectFavorite)
        .where(and(eq(projectFavorite.userId, userId), eq(projectFavorite.projectId, ctx.project.id)));
    }
    revalidatePath(`/workspaces/${ctx.workspace.slug}`, 'layout');
    return { success: true };
  } catch (error) {
    return toActionError(error, 'Could not update favourites.');
  }
}
