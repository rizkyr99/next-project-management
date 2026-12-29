import 'server-only';
import { and, eq, ilike, inArray, isNotNull, isNull, or } from 'drizzle-orm';
import { db } from '@/db/drizzle';
import { comment, project, projectGuest, task, taskStatus } from '@/db/schema';
import { parseTaskIdentifier } from '@/features/tasks/identifier';
import type { Role } from '@/lib/authz';

export interface SearchLimits {
  tasks: number;
  projects: number;
  comments: number;
}

export interface WorkspaceSearchHits {
  /** Projects the searcher can see, by ID (name and key). */
  projects: Map<string, { name: string; key: string }>;
  tasks: { id: string; number: number; title: string; projectId: string; statusName: string }[];
  projectMatches: { id: string; name: string; archived: Date | null }[];
  comments: { id: string; body: string; taskId: string; taskTitle: string; projectId: string }[];
}

/**
 * Tasks (title, description or identifier such as "NP-12"), projects and
 * comments in one workspace that a member can see. Guests (clients) search
 * only the active projects shared with them, never internal tasks, and only
 * client-visible comments on visible tasks. The caller must have checked
 * membership; `role` is the searcher's role in this workspace.
 */
export async function searchWorkspaceForUser(
  userId: string,
  ws: { id: string; role: Role },
  rawQuery: string,
  limits: SearchLimits,
): Promise<WorkspaceSearchHits | null> {
  const query = rawQuery.trim();
  const term = `%${query}%`;
  const isGuest = ws.role === 'guest';

  const workspaceProjects = await db
    .select({ id: project.id, name: project.name, key: project.key })
    .from(project)
    .leftJoin(projectGuest, and(eq(projectGuest.projectId, project.id), eq(projectGuest.userId, userId)))
    .where(
      and(
        eq(project.workspaceId, ws.id),
        isGuest ? and(isNotNull(projectGuest.projectId), isNull(project.archivedAt)) : undefined,
      ),
    );

  const projectIds = workspaceProjects.map((p) => p.id);
  if (projectIds.length === 0) return null;

  const parsedId = parseTaskIdentifier(query);
  const idMatchProject = parsedId
    ? workspaceProjects.find((p) => p.key?.toUpperCase() === parsedId.key)
    : undefined;

  const [tasks, projectMatches, comments] = await Promise.all([
    db
      .select({
        id: task.id,
        number: task.number,
        title: task.title,
        projectId: task.projectId,
        statusName: taskStatus.name,
      })
      .from(task)
      .innerJoin(taskStatus, eq(task.statusId, taskStatus.id))
      .where(
        and(
          inArray(task.projectId, projectIds),
          idMatchProject && parsedId
            ? or(
                and(eq(task.projectId, idMatchProject.id), eq(task.number, parsedId.number)),
                ilike(task.title, term),
                ilike(task.description, term),
              )
            : or(ilike(task.title, term), ilike(task.description, term)),
          // C2: nor the team's internal tasks.
          isGuest ? eq(task.internal, false) : undefined,
        ),
      )
      .limit(limits.tasks),

    db
      .select({ id: project.id, name: project.name, archived: project.archivedAt })
      .from(project)
      .where(and(eq(project.workspaceId, ws.id), inArray(project.id, projectIds), ilike(project.name, term)))
      .limit(limits.projects),

    db
      .select({
        id: comment.id,
        body: comment.body,
        taskId: comment.taskId,
        taskTitle: task.title,
        projectId: task.projectId,
      })
      .from(comment)
      .innerJoin(task, eq(comment.taskId, task.id))
      .where(
        and(
          inArray(task.projectId, projectIds),
          ilike(comment.body, term),
          // Internal comments, or any on an internal task, never surface for a client.
          isGuest ? and(eq(comment.clientVisible, true), eq(task.internal, false)) : undefined,
        ),
      )
      .limit(limits.comments),
  ]);

  return {
    projects: new Map(workspaceProjects.map((p) => [p.id, { name: p.name, key: p.key }])),
    tasks,
    projectMatches,
    comments,
  };
}
