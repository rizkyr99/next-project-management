import { db } from '@/db/drizzle';
import { attachment, comment, label, member, milestone, project, projectGuest, savedView, taskApproval, user } from '@/db/schema';
import { and, asc, count, desc, eq, inArray, isNull, ne, or } from 'drizzle-orm';
import type { ApprovalState } from '@/features/approvals/states';
import type { TaskFile } from '@/features/attachments/types';
import { CallButton } from '@/features/call/components/call-button';
import { ProjectViews } from '@/features/projects/components/project-views';
import { ViewSwitcher } from '@/features/projects/components/view-switcher';
import { getSession } from '@/lib/auth-session';
import { getActiveWorkspace } from '@/lib/workspace-context';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { ProjectActionsMenu } from '@/features/projects/components/project-actions-menu';
import type { Metadata } from 'next';
import { createHash } from 'node:crypto';
import { TaskDetailSheet } from '@/features/tasks/components/task-detail/task-detail-sheet';
import { ActiveFilterChips, TaskFilterBar } from '@/features/tasks/components/task-filter-bar';
import { ViewsMenu } from '@/features/views/components/views-menu';
import { ProjectLiveUpdates } from '@/features/tasks/components/project-live-updates';
import { RememberProject } from '@/features/search/components/remember-project';
import { projectSnapshot } from '@/features/tasks/snapshot';
import { ProjectDetails } from '@/features/projects/components/project-details';
import { RestoreProjectButton } from '@/features/projects/components/restore-project-button';
import { Archive } from 'lucide-react';
import { ProjectClientAudience, ProjectReadOnly } from '@/features/projects/read-only';
import { formatTaskId } from '@/features/tasks/identifier';
import { projectAudience } from '@/lib/project-audience';
import { ProjectMilestones } from '@/features/milestones/context';
import { getWorkspacePlan } from '@/lib/subscription';
import { planAllows } from '@/lib/plans';


export async function generateMetadata({
  params,
}: {
  params: Promise<{ workspaceSlug: string; projectId: string }>;
}): Promise<Metadata> {
  const { workspaceSlug, projectId } = await params;
  const session = await getSession();
  const ws = session ? await getActiveWorkspace(workspaceSlug, session.user.id) : null;
  if (!ws) return {};
  // Same scoping as the page: a project from another workspace (or, for a
  // guest, one not shared with them) gets no title.
  if (ws.role === 'guest' && !(await sharedWithGuest(projectId, session!.user.id))) return {};
  const [row] = await db
    .select({ name: project.name })
    .from(project)
    .where(and(eq(project.id, projectId), eq(project.workspaceId, ws.id)))
    .limit(1);
  return row ? { title: row.name } : {};
}

/** A guest sees a project only while it's shared with them and not archived. */
async function sharedWithGuest(projectId: string, userId: string) {
  const [row] = await db
    .select({ id: projectGuest.projectId })
    .from(projectGuest)
    .innerJoin(project, eq(project.id, projectGuest.projectId))
    .where(and(eq(projectGuest.projectId, projectId), eq(projectGuest.userId, userId), isNull(project.archivedAt)))
    .limit(1);
  return Boolean(row);
}

export default async function ProjectIdPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string; projectId: string }>;
}) {
  const { workspaceSlug, projectId } = await params;

  const session = await getSession();
  if (!session) redirect('/login');

  // Membership is resolved (and cached) by the workspace layout as well.
  const currentWorkspace = await getActiveWorkspace(workspaceSlug, session.user.id);
  if (!currentWorkspace) notFound();
  // Clients (guests) see only projects shared with them, read-only but for comments.
  const isGuest = currentWorkspace.role === 'guest';
  if (isGuest && !(await sharedWithGuest(projectId, session.user.id))) notFound();

  // The snapshot is taken before the data, so the live stream can tell
  // whether anything changed between this render and its first poll. Not in
  // parallel: a change landing between the two reads could make the snapshot
  // newer than the data, and the page would then stay stale (the next poll
  // matches it). Taken first, the worst case is one extra refresh.
  const snapshot = await projectSnapshot(projectId);
  const [workspaceMembers, workspaceLabels, data, savedViews, milestones] = await Promise.all([
    // The team plus this project's guests; never other clients.
    projectAudience(currentWorkspace.id, projectId),

    db
      .select({ id: label.id, name: label.name, color: label.color })
      .from(label)
      .where(eq(label.workspaceId, currentWorkspace.id))
      .orderBy(asc(label.name)),

    // Scoped to this workspace: a project ID from another tenant is a 404.
    db.query.project.findFirst({
      where: and(eq(project.id, projectId), eq(project.workspaceId, currentWorkspace.id)),
      with: {
        statuses: {
          orderBy: (taskStatus, { asc }) => [asc(taskStatus.order)],
          with: {
            tasks: {
              // C2: a client never receives the team's internal tasks.
              where: isGuest ? (t, { eq }) => eq(t.internal, false) : undefined,
              orderBy: (t, { asc }) => [asc(t.order)],
              with: {
                assignees: {
                  with: { user: true },
                },
                labels: {
                  with: { label: { columns: { id: true, name: true, color: true } } },
                },
                checklist: {
                  columns: { id: true, title: true, done: true, position: true },
                  orderBy: (c, { asc }) => [asc(c.position), asc(c.createdAt)],
                },
              },
            },
          },
        },
      },
    }),

    // D3: my saved views of this project (the team's only; clients get the filters alone).
    isGuest
      ? []
      : db
          .select({ id: savedView.id, name: savedView.name, query: savedView.query })
          .from(savedView)
          .where(and(eq(savedView.projectId, projectId), eq(savedView.userId, session.user.id)))
          .orderBy(asc(savedView.name)),

    // Milestones are Pro: on Free none are sent, so their controls don't show.
    getWorkspacePlan(currentWorkspace.id).then((plan) =>
      planAllows(plan, 'milestones')
        ? db
            .select({ id: milestone.id, name: milestone.name, dueDate: milestone.dueDate })
            .from(milestone)
            .innerJoin(project, eq(project.id, milestone.projectId))
            // Joined to the project so another workspace's ID returns nothing.
            .where(and(eq(milestone.projectId, projectId), eq(project.workspaceId, currentWorkspace.id)))
        : [],
    ),
  ]);

  if (!data) notFound();
  // The board goes to the browser; the share token (C4) never does, except to
  // owners and admins through the share dialog below.
  const board = { ...data, shareToken: undefined };

  // Per-task extras for the cards and the sheet, fetched together: comment
  // counts, the latest approval state (C3) and the Files list (B3).
  const allTaskIds = data.statuses.flatMap((s) => s.tasks.map((t) => t.id)) ?? [];
  const [commentCounts, approvals, fileRows] =
    allTaskIds.length === 0
      ? [[], [], []]
      : await Promise.all([
          db
            .select({ taskId: comment.taskId, count: count() })
            .from(comment)
            .where(
              and(
                inArray(comment.taskId, allTaskIds),
                // A client counts only the comments shared with them.
                isGuest ? eq(comment.clientVisible, true) : undefined,
              ),
            )
            .groupBy(comment.taskId),
          // Each task's latest approval round that wasn't withdrawn.
          db
            .selectDistinctOn([taskApproval.taskId], { taskId: taskApproval.taskId, status: taskApproval.status })
            .from(taskApproval)
            .where(and(inArray(taskApproval.taskId, allTaskIds), ne(taskApproval.status, 'cancelled')))
            .orderBy(taskApproval.taskId, desc(taskApproval.createdAt)),
          // A client sees the files shared with them and their own;
          // uploaders who are clients are marked as such.
          db
            .select({
              id: attachment.id,
              taskId: attachment.taskId,
              name: attachment.name,
              size: attachment.size,
              contentType: attachment.contentType,
              createdAt: attachment.createdAt,
              uploadedById: attachment.uploadedById,
              uploadedByName: user.name,
              uploaderRole: member.role,
              clientVisible: attachment.clientVisible,
            })
            .from(attachment)
            .leftJoin(user, eq(user.id, attachment.uploadedById))
            .leftJoin(member, and(eq(member.userId, attachment.uploadedById), eq(member.workspaceId, currentWorkspace.id)))
            .where(
              and(
                eq(attachment.projectId, projectId),
                eq(attachment.listed, true),
                isGuest
                  ? or(eq(attachment.clientVisible, true), eq(attachment.uploadedById, session.user.id))
                  : undefined,
              ),
            )
            .orderBy(asc(attachment.createdAt)),
        ]);
  const commentCountMap = Object.fromEntries(commentCounts.map((r) => [r.taskId, r.count]));
  const approvalMap = new Map(approvals.map((a) => [a.taskId, a.status as ApprovalState]));
  const filesByTask = new Map<string, TaskFile[]>();
  for (const { taskId, uploaderRole, ...f } of fileRows) {
    filesByTask.set(taskId, [...(filesByTask.get(taskId) ?? []), { ...f, fromClient: uploaderRole === 'guest' }]);
  }

  for (const status of data.statuses) {
    for (const t of status.tasks) {
      Object.assign(t, {
        identifier: formatTaskId(data.key, t.number),
        approval: approvalMap.get(t.id) ?? null,
        files: filesByTask.get(t.id) ?? [],
      });
    }
  }

  // The list and table keep local state (optimistic edits); remount them
  // whenever the server data they show changes. The board syncs itself.
  const boardKey = createHash('sha1')
    .update(
      JSON.stringify(
        data.statuses.map((s) => [
          s.id,
          s.name,
          s.color,
          s.isDefault,
          s.tasks.map((t) => [
            t.id,
            t.title,
            t.priority,
            t.dueDate?.getTime() ?? null,
            Boolean(t.description),
            t.assignees.map((a) => a.user.id),
            t.labels.map((l) => [l.label.id, l.label.name, l.label.color]),
            t.dueHasTime,
            t.internal,
            t.startDate,
            t.milestoneId,
            t.checklist.map((c) => [c.id, c.done]),
            approvalMap.get(t.id) ?? null,
            (filesByTask.get(t.id) ?? []).map((f) => [f.id, f.clientVisible]),
          ]),
        ]),
      ),
    )
    .digest('base64url');

  // Work is assigned to the team only; guests of this project can still be @mentioned.
  const teamMembers = workspaceMembers.filter((m) => m.role !== 'guest');

  // C2: a client sees this project (guests, or a share link): offer "internal" on tasks.
  const clientAudience = !isGuest && (teamMembers.length < workspaceMembers.length || Boolean(data.shareToken));

  return (
    <ProjectReadOnly readOnly={isGuest}>
    <ProjectClientAudience value={clientAudience}>
    <ProjectMilestones milestones={milestones}>
    <div className='h-full flex flex-col'>
      <ProjectLiveUpdates projectId={data.id} snapshot={snapshot} />
      <RememberProject workspaceSlug={workspaceSlug} projectId={data.id} name={data.name} />
      {data.archivedAt && (
        <div
          role='status'
          className='flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-muted/60 px-4 py-2 text-sm'>
          <Archive className='size-4 text-muted-foreground' aria-hidden />
          <span className='flex-1'>
            This project is archived. It&apos;s hidden from the sidebar and My tasks, and sends no reminders.
          </span>
          {!isGuest && <RestoreProjectButton projectId={data.id} projectName={data.name} />}
        </div>
      )}
      <div className='border-b'>
        <div className='px-4 pt-4 pb-3.5 sm:px-6'>
          <div className='flex items-start justify-between gap-4'>
            <div className='min-w-0 flex-1'>
              <div className='flex flex-wrap items-center gap-x-2.5 gap-y-1'>
                <h1 className='truncate text-xl font-semibold tracking-tight'>{data.name}</h1>
                <span
                  className='inline-flex shrink-0 items-center rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground'
                  title={`Project key: ${data.key}`}>
                  {data.key}
                </span>
                <ProjectDetails
                  clientName={data.clientName}
                  deadline={data.deadline}
                  status={data.status}
                  className='sm:ml-1'
                />
              </div>
              {data.description && (
                <p className='mt-1.5 max-w-3xl text-sm text-muted-foreground line-clamp-2'>
                  {data.description}
                </p>
              )}
            </div>
            {!isGuest && (
              <div className='flex shrink-0 items-center gap-2'>
                <CallButton
                  projectId={projectId}
                  currentUserId={session.user.id}
                  currentUserName={session.user.name ?? 'User'}
                />
                <ProjectActionsMenu
                  project={{
                    id: data.id,
                    name: data.name,
                    description: data.description,
                    clientName: data.clientName,
                    deadline: data.deadline,
                    status: data.status,
                    archived: data.archivedAt !== null,
                    // Only owners and admins manage the share link (C4).
                    ...((currentWorkspace.role === 'owner' || currentWorkspace.role === 'admin') && {
                      shareToken: data.shareToken,
                    }),
                  }}
                  canDelete={currentWorkspace.role === 'owner' || currentWorkspace.role === 'admin'}
                  variant='header'
                />
              </div>
            )}
          </div>
        </div>
        <Suspense>
          <div className='border-t border-border/60 bg-muted/20 px-4 py-2 sm:px-6'>
            <div className='flex flex-wrap items-center justify-between gap-x-4 gap-y-2'>
              <div className='flex min-w-0 max-w-full items-center gap-2'>
                <ViewSwitcher />
                {!isGuest && (
                  <>
                    <span className='hidden h-4 w-px shrink-0 bg-border sm:block' aria-hidden />
                    <ViewsMenu projectId={data.id} saved={savedViews} approvals={approvals.length > 0} />
                  </>
                )}
              </div>
              <TaskFilterBar
                members={teamMembers.map((m) => ({ id: m.id, name: m.name }))}
                currentUserId={session.user.id}
                labels={workspaceLabels}
                showApproval={approvals.length > 0}
              />
            </div>
            <ActiveFilterChips
              members={teamMembers.map((m) => ({ id: m.id, name: m.name }))}
              labels={workspaceLabels}
            />
          </div>
        </Suspense>
      </div>
      {/* The view lives in the URL and switches without a server request. */}
      <ProjectViews
        project={board}
        commentCountMap={commentCountMap}
        workspaceMembers={teamMembers}
        currentUserId={session.user.id}
        dataKey={boardKey}
      />
      <Suspense>
        <TaskDetailSheet
          projectId={data.id}
          projectName={data.name}
          labels={workspaceLabels}
          statuses={data.statuses}
          members={teamMembers}
          mentionable={workspaceMembers}
          currentUserId={session.user.id}
        />
      </Suspense>
    </div>
    </ProjectMilestones>
    </ProjectClientAudience>
    </ProjectReadOnly>
  );
}
