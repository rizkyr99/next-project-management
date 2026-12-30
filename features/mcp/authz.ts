import 'server-only';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db/drizzle';
import { checklistItem, member, project, projectGuest, task, workspace } from '@/db/schema';
import { AuthzError, type AccessOptions, type Role } from '@/lib/authz';

function assertRole(role: Role, opts?: AccessOptions, sharedWithGuest?: boolean) {
  if (role === 'guest' && !(opts?.allowGuests && sharedWithGuest !== false)) {
    throw new AuthzError();
  }
  if (opts?.roles && !opts.roles.includes(role)) {
    throw new AuthzError();
  }
}

const guestJoin = (projectIdColumn: typeof project.id, userId: string) =>
  and(eq(projectGuest.projectId, projectIdColumn), eq(projectGuest.userId, userId));

export async function requireWorkspaceMemberForUser(
  userId: string,
  workspaceIdentifier: { workspaceId?: string; workspaceSlug?: string },
  opts?: AccessOptions,
) {
  const predicate = workspaceIdentifier.workspaceId
    ? eq(workspace.id, workspaceIdentifier.workspaceId)
    : workspaceIdentifier.workspaceSlug
      ? eq(workspace.slug, workspaceIdentifier.workspaceSlug)
      : null;

  if (!predicate) throw new AuthzError();

  const [row] = await db
    .select({
      id: workspace.id,
      slug: workspace.slug,
      name: workspace.name,
      role: member.role,
    })
    .from(workspace)
    .innerJoin(member, and(eq(member.workspaceId, workspace.id), eq(member.userId, userId)))
    .where(predicate)
    .limit(1);

  if (!row) throw new AuthzError();
  assertRole(row.role, opts);

  const { role, ...ws } = row;
  return { workspace: ws, role };
}

export async function requireProjectAccessForUser(
  userId: string,
  projectId: string,
  opts?: AccessOptions,
) {
  const [row] = await db
    .select({
      projectId: project.id,
      projectKey: project.key,
      projectName: project.name,
      projectDescription: project.description,
      projectStatus: project.status,
      projectClientName: project.clientName,
      projectDeadline: project.deadline,
      projectArchivedAt: project.archivedAt,
      workspaceId: workspace.id,
      workspaceSlug: workspace.slug,
      role: member.role,
      shared: projectGuest.projectId,
    })
    .from(project)
    .innerJoin(workspace, eq(workspace.id, project.workspaceId))
    .innerJoin(member, and(eq(member.workspaceId, project.workspaceId), eq(member.userId, userId)))
    .leftJoin(projectGuest, guestJoin(project.id, userId))
    .where(eq(project.id, projectId))
    .limit(1);

  if (!row) throw new AuthzError();
  assertRole(row.role, opts, row.shared !== null);

  return {
    role: row.role,
    project: {
      id: row.projectId,
      key: row.projectKey,
      name: row.projectName,
      description: row.projectDescription,
      status: row.projectStatus,
      clientName: row.projectClientName,
      deadline: row.projectDeadline,
      archivedAt: row.projectArchivedAt,
    },
    workspace: { id: row.workspaceId, slug: row.workspaceSlug },
  };
}

export async function requireTaskAccessForUser(
  userId: string,
  taskId: string,
  opts?: AccessOptions,
) {
  const [row] = await db
    .select({
      taskId: task.id,
      taskNumber: task.number,
      taskTitle: task.title,
      taskDescription: task.description,
      taskPriority: task.priority,
      taskStartDate: task.startDate,
      taskDueDate: task.dueDate,
      taskDueHasTime: task.dueHasTime,
      taskOrder: task.order,
      statusId: task.statusId,
      internal: task.internal,
      milestoneId: task.milestoneId,
      projectId: project.id,
      projectKey: project.key,
      workspaceId: workspace.id,
      workspaceSlug: workspace.slug,
      role: member.role,
      shared: projectGuest.projectId,
    })
    .from(task)
    .innerJoin(project, eq(project.id, task.projectId))
    .innerJoin(workspace, eq(workspace.id, project.workspaceId))
    .innerJoin(member, and(eq(member.workspaceId, project.workspaceId), eq(member.userId, userId)))
    .leftJoin(projectGuest, guestJoin(project.id, userId))
    .where(eq(task.id, taskId))
    .limit(1);

  if (!row) throw new AuthzError();
  // Clients (guests) cannot see internal tasks or their comments/checklists.
  assertRole(row.role, opts, row.shared !== null && !row.internal);

  return {
    role: row.role,
    task: {
      id: row.taskId,
      number: row.taskNumber,
      title: row.taskTitle,
      description: row.taskDescription,
      priority: row.taskPriority,
      startDate: row.taskStartDate,
      dueDate: row.taskDueDate,
      dueHasTime: row.taskDueHasTime,
      order: row.taskOrder,
      statusId: row.statusId,
      internal: row.internal,
      milestoneId: row.milestoneId,
    },
    project: { id: row.projectId, key: row.projectKey },
    workspace: { id: row.workspaceId, slug: row.workspaceSlug },
  };
}

export async function requireChecklistItemAccessForUser(
  userId: string,
  itemId: string,
  opts?: AccessOptions,
) {
  const [row] = await db
    .select({
      itemId: checklistItem.id,
      taskId: checklistItem.taskId,
      title: checklistItem.title,
      done: checklistItem.done,
      internal: task.internal,
      projectId: project.id,
      workspaceId: workspace.id,
      role: member.role,
      shared: projectGuest.projectId,
    })
    .from(checklistItem)
    .innerJoin(task, eq(task.id, checklistItem.taskId))
    .innerJoin(project, eq(project.id, task.projectId))
    .innerJoin(workspace, eq(workspace.id, project.workspaceId))
    .innerJoin(member, and(eq(member.workspaceId, project.workspaceId), eq(member.userId, userId)))
    .leftJoin(projectGuest, guestJoin(project.id, userId))
    .where(eq(checklistItem.id, itemId))
    .limit(1);

  if (!row) throw new AuthzError();
  assertRole(row.role, opts, row.shared !== null && !row.internal);

  return {
    role: row.role,
    item: { id: row.itemId, taskId: row.taskId, title: row.title, done: row.done },
    project: { id: row.projectId },
    workspace: { id: row.workspaceId },
  };
}
