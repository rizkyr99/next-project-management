import { db } from '@/db/drizzle';
import {
  member,
  project,
  task,
  taskAssignee,
  taskStatus,
  workspace,
} from '@/db/schema';
import { auth } from '@/lib/auth';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { MyTasksView } from '@/features/tasks/components/my-tasks-view';
import { formatTaskId } from '@/features/tasks/identifier';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'My tasks' };

export default async function MyTasksPage({
  params,
}: {
  params: Promise<{ readonly workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect('/login');

  const [currentWorkspace] = await db
    .select({ id: workspace.id, role: member.role })
    .from(workspace)
    .innerJoin(member, eq(member.workspaceId, workspace.id))
    .where(
      and(
        eq(workspace.slug, workspaceSlug),
        eq(member.userId, session.user.id),
      ),
    );

  if (!currentWorkspace) redirect('/create-workspace');
  // Guests aren't assigned work.
  if (currentWorkspace.role === 'guest') redirect(`/workspaces/${workspaceSlug}`);

  const rawTasks = await db
    .select({
      id: task.id,
      number: task.number,
      title: task.title,
      priority: task.priority,
      dueDate: task.dueDate,
      dueHasTime: task.dueHasTime,
      createdAt: task.createdAt,
      statusId: task.statusId,
      statusName: taskStatus.name,
      // The last column means done, the rule the board and reminders use.
      done: sql<boolean>`${task.statusId} = (select s.id from ${taskStatus} s where s.project_id = ${task.projectId} order by s."order" desc limit 1)`,
      projectId: project.id,
      projectKey: project.key,
      projectName: project.name,
    })
    .from(taskAssignee)
    .innerJoin(task, eq(taskAssignee.taskId, task.id))
    .innerJoin(taskStatus, eq(task.statusId, taskStatus.id))
    .innerJoin(project, eq(task.projectId, project.id))
    .where(
      and(
        eq(taskAssignee.userId, session.user.id),
        eq(project.workspaceId, currentWorkspace.id),
        // Finished (archived) projects drop out of the daily list.
        isNull(project.archivedAt),
      ),
    )
    .orderBy(asc(task.createdAt));

  const myTasks = rawTasks.map(({ projectKey, number, ...rest }) => ({
    ...rest,
    identifier: formatTaskId(projectKey, number),
  }));

  return (
    <div className='flex-1 flex flex-col'>
      <div className='px-4 py-4 border-b'>
        <h1 className='text-lg font-semibold'>My tasks</h1>
        <p className='text-sm text-muted-foreground'>
          Tasks assigned to you across all projects in this workspace.
        </p>
      </div>
      <MyTasksView tasks={myTasks} workspaceSlug={workspaceSlug} />
    </div>
  );
}
