'use server';

import { db } from '@/db/drizzle';
import { member, workspace } from '@/db/schema';
import { auth } from '@/lib/auth';
import { and, eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import { formatTaskId } from '@/features/tasks/identifier';
import { searchWorkspaceForUser } from './query';

export interface SearchResult {
  type: 'task' | 'project' | 'comment';
  id: string;
  title: string;
  subtitle: string;
  projectId: string;
  /** Set for tasks and comments: opens that task's sheet. */
  taskId?: string;
  workspaceSlug: string;
}

export async function searchWorkspace(query: string, workspaceSlug: string): Promise<SearchResult[]> {
  if (!query.trim() || query.length < 2) return [];

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return [];

  // Resolve workspace and verify membership
  const [ws] = await db
    .select({ id: workspace.id, role: member.role })
    .from(workspace)
    .innerJoin(member, and(eq(member.workspaceId, workspace.id), eq(member.userId, session.user.id)))
    .where(eq(workspace.slug, workspaceSlug))
    .limit(1);

  if (!ws) return [];

  const hits = await searchWorkspaceForUser(session.user.id, ws, query, { tasks: 8, projects: 5, comments: 5 });
  if (!hits) return [];
  const { tasks, projectMatches: projects, comments } = hits;
  const projectName = (id: string) => hits.projects.get(id)?.name;

  // Both queries are scoped to this workspace's projects in SQL.
  const taskResults: SearchResult[] = tasks.map((t) => {
    const code = formatTaskId(hits.projects.get(t.projectId)?.key, t.number);
    return {
      type: 'task',
      id: t.id,
      title: code ? `${code} · ${t.title}` : t.title,
      subtitle: `${projectName(t.projectId) ?? 'Unknown project'} · ${t.statusName}`,
      projectId: t.projectId,
      taskId: t.id,
      workspaceSlug,
    };
  });

  const projectResults: SearchResult[] = projects.map((p) => ({
    type: 'project',
    id: p.id,
    title: p.name,
    subtitle: p.archived ? 'Archived project' : 'Project',
    projectId: p.id,
    workspaceSlug,
  }));

  const commentResults: SearchResult[] = comments.map((c) => ({
    type: 'comment',
    id: c.id,
    title: c.body.length > 60 ? c.body.slice(0, 60) + '…' : c.body,
    subtitle: `Comment on: ${c.taskTitle}`,
    projectId: c.projectId,
    taskId: c.taskId,
    workspaceSlug,
  }));

  return [...taskResults, ...projectResults, ...commentResults];
}
