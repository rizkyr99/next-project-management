import 'server-only';
import { eq } from 'drizzle-orm';
import { db } from '@/db/drizzle';
import { checklistItem, label, project, task, taskLabel, taskStatus } from '@/db/schema';
import { MAX_LABELS_PER_WORKSPACE } from '@/features/labels/schema';
import { templateToRows } from '@/features/templates/convert';
import { dayInZone, safeTimeZone } from '@/features/templates/dates';
import { loadTemplate } from '@/features/templates/load';
import { insertActivity } from '@/lib/activity';
import { enforceRateLimit } from '@/lib/rate-limit';
import { resolveUniqueProjectKey } from '@/lib/task-number';

export interface NewProjectInput {
  workspaceId: string;
  actorId: string;
  name: string;
  description?: string | null;
  /** "builtin:…" or a template saved in this workspace. */
  templateId?: string;
  /** "YYYY-MM-DD": template due dates count from this day. */
  startDate?: string;
  /** IANA zone, so day-only template due dates land on the right day. */
  timeZone?: string;
}

/**
 * Creates a project, blank (To Do, In Progress, Done) or from a template.
 * The caller has already checked the actor is a team member of the workspace.
 * Shared by the New project dialog and the MCP server.
 */
export async function createProjectInWorkspace(
  input: NewProjectInput,
): Promise<{ project: typeof project.$inferSelect; templateName?: string } | { error: string }> {
  const { workspaceId, actorId, name, templateId, startDate } = input;

  // IDs are generated up front so the project and everything in it can be
  // written in one batch (a single transaction): a failure can never leave
  // a project without columns, or half a template. New blank projects start
  // empty; the guided tour lives in each workspace's "Getting started"
  // project (P4.3).
  const projectId = crypto.randomUUID();
  const insertProject = (projectKey: string, nextTaskNumber = 1) =>
    db
      .insert(project)
      .values({
        id: projectId,
        name,
        key: projectKey,
        nextTaskNumber,
        description: input.description?.trim() || null,
        workspaceId,
      })
      .returning();

  let templateName: string | undefined;
  let newProject: typeof project.$inferSelect;
  if (templateId) {
    await enforceRateLimit('templates', actorId);
    const template = await loadTemplate(templateId, workspaceId);
    if (!template) return { error: 'That template no longer exists. Pick another one.' };
    templateName = template.name;

    const timeZone = safeTimeZone(input.timeZone);
    const existingLabels = await db
      .select({ id: label.id, name: label.name })
      .from(label)
      .where(eq(label.workspaceId, workspaceId));
    const projectKey = await resolveUniqueProjectKey(workspaceId, name);
    const rows = templateToRows(template.data, {
      projectId,
      workspaceId,
      startDay: startDate || dayInZone(new Date(), timeZone),
      timeZone,
      existingLabels,
      labelSlots: Math.max(0, MAX_LABELS_PER_WORKSPACE - existingLabels.length),
    });

    const [[created]] = await db.batch([
      insertProject(projectKey, rows.tasks.length + 1),
      db.insert(taskStatus).values(rows.statuses),
      ...(rows.labels.length ? [db.insert(label).values(rows.labels)] : []),
      ...(rows.tasks.length ? [db.insert(task).values(rows.tasks)] : []),
      ...(rows.taskLabels.length ? [db.insert(taskLabel).values(rows.taskLabels)] : []),
      ...(rows.checklist.length ? [db.insert(checklistItem).values(rows.checklist)] : []),
    ]);
    newProject = created;
  } else {
    const projectKey = await resolveUniqueProjectKey(workspaceId, name);
    const [[created]] = await db.batch([
      insertProject(projectKey),
      db.insert(taskStatus).values([
        { name: 'To Do', order: 1, projectId, isDefault: true },
        { name: 'In Progress', order: 2, projectId },
        { name: 'Done', order: 3, projectId },
      ]),
    ]);
    newProject = created;
  }

  await insertActivity({
    workspaceId,
    actorId,
    action: 'project.created',
    projectId,
    metadata: { projectName: name, ...(templateName && { templateName }) },
  });

  return { project: newProject, templateName };
}
