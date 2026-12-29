import { db } from '@/db/drizzle';
import { label, member, project, task, taskAssignee, taskLabel, taskStatus, user } from '@/db/schema';
import { WorkspaceTimelineView, type WorkspaceTimelineTask } from '@/features/timeline/components/workspace-timeline-view';
import type { PortfolioProject } from '@/features/timeline/portfolio';
import { formatTaskId } from '@/features/tasks/identifier';
import { getSession } from '@/lib/auth-session';
import { planAllows } from '@/lib/plans';
import { getWorkspacePlan } from '@/lib/subscription';
import { getActiveWorkspace } from '@/lib/workspace-context';
import { and, asc, eq, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';

export const metadata: Metadata = { title: 'Timeline' };

/** Enough for any studio; a cap keeps one huge workspace from slowing the page. */
const MAX_TASKS = 3000;

/**
 * Every active project's scheduled tasks on one timeline (Pro and Studio).
 * Team only: clients see just the projects shared with them.
 */
export default async function WorkspaceTimelinePage({ params }: Readonly<{ params: Promise<{ workspaceSlug: string }> }>) {
  const { workspaceSlug } = await params;
  const session = await getSession();
  if (!session) redirect('/login');
  const ws = await getActiveWorkspace(workspaceSlug, session.user.id);
  if (!ws) notFound();
  if (ws.role === 'guest') redirect(`/workspaces/${workspaceSlug}`);

  const header = (
    <div className='border-b px-4 py-4'>
      <h1 className='text-lg font-semibold'>Timeline</h1>
      <p className='text-sm text-muted-foreground'>
        Every active project and its scheduled tasks, side by side. Diamonds mark project deadlines.
      </p>
    </div>
  );

  // Not on the plan: load nothing, show the upgrade.
  if (!planAllows(await getWorkspacePlan(ws.id), 'workspaceTimeline')) {
    return (
      <div className='flex flex-1 flex-col'>
        {header}
        <WorkspaceTimelineView
          locked
          workspaceSlug={workspaceSlug}
          currentUserId={session.user.id}
          projects={[]}
          tasks={[]}
          members={[]}
          labels={[]}
        />
      </div>
    );
  }

  // Done means the project's last column, as everywhere else.
  const lastColumnId = sql`(select s.id from ${taskStatus} s where s.project_id = ${task.projectId} order by s."order" desc limit 1)`;

  const [projects, rows, members, labels] = await Promise.all([
    db
      .select({ id: project.id, name: project.name, key: project.key, deadline: project.deadline, status: project.status })
      .from(project)
      .where(and(eq(project.workspaceId, ws.id), isNull(project.archivedAt)))
      .orderBy(asc(project.name)),
    db
      .select({
        id: task.id,
        number: task.number,
        title: task.title,
        priority: task.priority,
        startDate: task.startDate,
        dueDate: task.dueDate,
        dueHasTime: task.dueHasTime,
        statusId: task.statusId,
        statusName: taskStatus.name,
        statusColor: taskStatus.color,
        done: sql<boolean>`${task.statusId} = ${lastColumnId}`,
        projectId: project.id,
        projectKey: project.key,
      })
      .from(task)
      .innerJoin(project, eq(project.id, task.projectId))
      .innerJoin(taskStatus, eq(taskStatus.id, task.statusId))
      .where(
        and(
          eq(project.workspaceId, ws.id),
          isNull(project.archivedAt),
          or(isNotNull(task.startDate), isNotNull(task.dueDate)),
        ),
      )
      .orderBy(asc(task.dueDate))
      .limit(MAX_TASKS),
    db
      .select({ id: user.id, name: user.name })
      .from(member)
      .innerJoin(user, eq(user.id, member.userId))
      .where(and(eq(member.workspaceId, ws.id), ne(member.role, 'guest')))
      .orderBy(asc(user.name)),
    db
      .select({ id: label.id, name: label.name, color: label.color })
      .from(label)
      .where(eq(label.workspaceId, ws.id))
      .orderBy(asc(label.name)),
  ]);

  const taskIds = rows.map((r) => r.id);
  const [assigneeRows, labelRows] =
    taskIds.length === 0
      ? [[], []]
      : await Promise.all([
          db
            .select({ taskId: taskAssignee.taskId, id: user.id, name: user.name, image: user.image })
            .from(taskAssignee)
            .innerJoin(user, eq(user.id, taskAssignee.userId))
            .where(inArray(taskAssignee.taskId, taskIds)),
          db
            .select({ taskId: taskLabel.taskId, id: label.id, name: label.name, color: label.color })
            .from(taskLabel)
            .innerJoin(label, eq(label.id, taskLabel.labelId))
            .where(inArray(taskLabel.taskId, taskIds)),
        ]);

  const assigneesByTask = new Map<string, WorkspaceTimelineTask['assignees']>();
  for (const { taskId, ...person } of assigneeRows) {
    const list = assigneesByTask.get(taskId) ?? [];
    list.push({ user: person });
    assigneesByTask.set(taskId, list);
  }
  const labelsByTask = new Map<string, NonNullable<WorkspaceTimelineTask['labels']>>();
  for (const { taskId, ...info } of labelRows) {
    const list = labelsByTask.get(taskId) ?? [];
    list.push({ label: info });
    labelsByTask.set(taskId, list);
  }

  const tasks: WorkspaceTimelineTask[] = rows.map(({ projectKey, number, ...row }) => ({
    ...row,
    number,
    identifier: formatTaskId(projectKey, number),
    assignees: assigneesByTask.get(row.id) ?? [],
    labels: labelsByTask.get(row.id) ?? [],
  }));

  return (
    <div className='flex flex-1 flex-col'>
      {header}
      <WorkspaceTimelineView
        locked={false}
        workspaceSlug={workspaceSlug}
        currentUserId={session.user.id}
        projects={projects satisfies PortfolioProject[]}
        tasks={tasks}
        members={members}
        labels={labels}
      />
    </div>
  );
}
