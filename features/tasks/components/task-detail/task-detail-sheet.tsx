'use client';

import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { TaskActivity } from '@/features/activity/components/task-activity';
import { Trash2 } from 'lucide-react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { forgetRecent, rememberRecent } from '@/features/search/recent';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import {
  updateTaskAssignees,
  updateTaskDescription,
  updateTaskDueDate,
  updateTaskStartDate,
  updateTaskPriority,
  updateTaskStatus,
  updateTaskTitle,
} from '../../actions';
import { usePendingDeletes } from '../../pending-deletes';
import { closeTask, TASK_PARAM } from '../../task-link';
import { TaskComments } from '../task-comments';
import { TaskApproval } from '@/features/approvals/components/task-approval';
import type { Person, Priority, TaskData } from '../task-meta';
import { deleteTaskWithUndo } from './delete-task';
import { CopyTaskLink } from './copy-task-link';
import { useQueryClient } from '@tanstack/react-query';
import { TaskActionsMenu } from './task-actions-menu';
import { InternalBadge } from '../internal-badge';
import { CopyTaskIdentifier } from '../task-identifier';
import { FollowTaskButton, markFollowing } from './follow-task-button';
import { LabelPicker } from '@/features/labels/components/label-picker';
import { setTaskLabels } from '@/features/labels/actions';
import type { LabelInfo } from '@/features/labels/schema';
import { TaskDescription } from './task-description';
import { TaskChecklist } from '@/features/checklists/components/task-checklist';
import { TaskFiles } from '@/features/attachments/components/task-files';
import { useReadOnly } from '@/features/projects/read-only';
import { LabelChips } from '@/features/labels/components/label-chip';
import { TaskProperties } from './task-properties';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { setTaskMilestone } from '@/features/milestones/actions';
import { useProjectMilestones } from '@/features/milestones/context';
import { compareMilestones } from '@/features/milestones/progress';
import { formatDay } from '../../due';
import { useUpgrade } from '@/features/billing/components/upgrade';

type SheetTask = TaskData & { statusId: string };

/** The milestone picker's value for "none" (Select items can't have an empty value). */
const NO_MILESTONE = 'none';

interface TaskDetailSheetProps {
  projectId: string;
  /** Shown under the task in ⌘K's recent items. */
  projectName: string;
  /** The workspace's labels, for the picker. */
  labels: LabelInfo[];
  statuses: { id: string; name: string; tasks: SheetTask[] }[];
  /** The team: who tasks can be assigned to. */
  members: Person[];
  /** Everyone who can see the project (team and its guests), for @mentions. */
  mentionable?: Person[];
  currentUserId: string;
}

/**
 * The project page's single task sheet, driven by `?task=<id>`. It reads the
 * task from the page's server data, so any refresh (our own revalidation or
 * another member's change) shows here too.
 */
export function TaskDetailSheet({
  projectId,
  projectName,
  labels,
  statuses,
  members,
  mentionable = members,
  currentUserId,
}: TaskDetailSheetProps) {
  const taskId = useSearchParams().get(TASK_PARAM);
  const { workspaceSlug } = useParams<{ workspaceSlug: string }>();
  const hidden = usePendingDeletes();

  const task = useMemo(() => {
    if (!taskId || hidden.has(taskId)) return null;
    for (const status of statuses) {
      const found = status.tasks.find((t) => t.id === taskId);
      if (found) return found;
    }
    return null;
  }, [statuses, taskId, hidden]);

  // Opened tasks are listed in ⌘K before typing.
  useEffect(() => {
    if (task) rememberRecent(workspaceSlug, { type: 'task', id: task.id, title: task.title, projectId, projectName });
  }, [task, workspaceSlug, projectId, projectName]);

  // A task id we can't find. It may be brand new (its card shows from the
  // board's local update before the page data catches up), so refresh once
  // first; only if it's still missing is it really gone (deleted, or a bad URL).
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const refreshedFor = useRef<string | null>(null);
  // The page data at the time of that refresh. The verdict waits until newer
  // data arrives: a fast refresh can finish within one commit, so watching
  // isRefreshing alone could miss it and never report.
  const statusesAtRefresh = useRef<typeof statuses | null>(null);
  const reported = useRef<string | null>(null);
  useEffect(() => {
    if (!taskId || task || hidden.has(taskId)) return;
    if (reported.current === taskId) return;
    if (refreshedFor.current !== taskId) {
      refreshedFor.current = taskId;
      statusesAtRefresh.current = statuses;
      startRefresh(() => router.refresh());
      return;
    }
    if (isRefreshing || statuses === statusesAtRefresh.current) return;
    reported.current = taskId;
    toast.error('That task no longer exists.', { position: 'top-center' });
    forgetRecent(workspaceSlug, { type: 'task', id: taskId });
    closeTask();
  }, [taskId, task, hidden, isRefreshing, router, statuses, workspaceSlug]);

  const statusOptions = useMemo(() => statuses.map((s) => ({ id: s.id, name: s.name })), [statuses]);

  // The sheet opens from a card or row, not a Dialog trigger, so Radix can't
  // return focus on its own: remember what was focused when it opened and go
  // back there when it closes (WCAG 2.4.3).
  const openerRef = useRef<HTMLElement | null>(null);
  const isOpen = task !== null;
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) setWasOpen(isOpen);
  useEffect(() => {
    if (isOpen && !wasOpen && document.activeElement instanceof HTMLElement) {
      openerRef.current = document.activeElement;
    }
  }, [isOpen, wasOpen]);

  return (
    <Sheet open={task !== null} onOpenChange={(open) => !open && closeTask()}>
      <SheetContent
        aria-describedby={undefined}
        onOpenAutoFocus={() => {
          if (!openerRef.current && document.activeElement instanceof HTMLElement) {
            openerRef.current = document.activeElement;
          }
        }}
        onCloseAutoFocus={(event) => {
          const opener = openerRef.current;
          openerRef.current = null;
          if (opener?.isConnected) {
            event.preventDefault();
            opener.focus();
          }
        }}
        className='w-full sm:max-w-xl gap-0 overflow-y-auto'>
        {task && (
          <TaskDetailBody
            key={task.id}
            task={task}
            projectId={projectId}
            labels={labels}
            statuses={statusOptions}
            members={members}
            mentionable={mentionable}
            currentUserId={currentUserId}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

type Overrides = Partial<{
  title: string;
  statusId: string;
  priority: Priority;
  /** Date and whether it includes a time, saved together. */
  due: { date: Date | null; hasTime: boolean };
  startDate: string | null;
  labelIds: string[];
  assigneeIds: string[];
  description: string | null;
  milestoneId: string | null;
}>;

function TaskDetailBody({
  task,
  projectId,
  labels,
  statuses,
  members,
  mentionable,
  currentUserId,
}: {
  task: SheetTask;
  projectId: string;
  labels: LabelInfo[];
  statuses: { id: string; name: string }[];
  members: Person[];
  mentionable: Person[];
  currentUserId: string;
}) {
  // Optimistic edits sit on top of the server data. A refresh drops only the
  // overrides with no save in flight: a refresh triggered by one save must
  // not erase a newer edit that's still saving (e.g. two quick assignee
  // toggles), or the next edit would be built on stale values.
  const [overrides, setOverrides] = useState<Overrides>({});
  const [inFlight, setInFlight] = useState<Partial<Record<keyof Overrides, number>>>({});
  const [serverTask, setServerTask] = useState(task);
  if (serverTask !== task) {
    setServerTask(task);
    setOverrides((prev) => {
      const kept: Overrides = {};
      for (const key of Object.keys(prev) as (keyof Overrides)[]) {
        if ((inFlight[key] ?? 0) > 0) Object.assign(kept, { [key]: prev[key] });
      }
      return kept;
    });
  }

  const readOnly = useReadOnly();
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);

  const title = overrides.title ?? task.title;
  const statusId = overrides.statusId ?? task.statusId;
  const priority = overrides.priority ?? task.priority;
  const due = overrides.due ?? { date: task.dueDate ?? null, hasTime: Boolean(task.dueHasTime) };
  const startDate = overrides.startDate !== undefined ? overrides.startDate : (task.startDate ?? null);
  const labelIds = overrides.labelIds ?? (task.labels ?? []).map((l) => l.label.id);
  const description = overrides.description !== undefined ? overrides.description : (task.description ?? null);
  const assigneeIds = overrides.assigneeIds ?? task.assignees.map((a) => a.user.id);
  const milestoneId = overrides.milestoneId !== undefined ? overrides.milestoneId : (task.milestoneId ?? null);
  const milestones = useProjectMilestones();
  const milestoneOptions = useMemo(() => [...milestones].sort(compareMilestones), [milestones]);
  const currentMilestone = milestones.find((m) => m.id === milestoneId) ?? null;
  // Without milestones on the plan (a downgrade), a task can only leave the one it's in.
  const milestonesOn = useUpgrade().canUse('milestones');

  const assigneeOptions = useMemo(() => {
    const map = new Map<string, Person>();
    for (const m of members) map.set(m.id, m);
    // Keep showing assignees who have since left the workspace.
    for (const a of task.assignees) if (!map.has(a.user.id)) map.set(a.user.id, a.user);
    return [...map.values()];
  }, [members, task.assignees]);
  const queryClient = useQueryClient();
  const me = { id: currentUserId, name: members.find((m) => m.id === currentUserId)?.name ?? 'You' };
  const assignees = assigneeIds
    .map((id) => assigneeOptions.find((a) => a.id === id))
    .filter((a): a is Person => Boolean(a));

  async function save<K extends keyof Overrides>(key: K, value: Overrides[K], action: () => Promise<{ error?: string }>) {
    setOverrides((prev) => ({ ...prev, [key]: value }));
    setInFlight((prev) => ({ ...prev, [key]: (prev[key] ?? 0) + 1 }));
    let result: { error?: string };
    try {
      result = await action();
    } catch {
      result = { error: 'Something went wrong. Please try again.' };
    } finally {
      setInFlight((prev) => ({ ...prev, [key]: Math.max(0, (prev[key] ?? 0) - 1) }));
    }
    if (result.error !== undefined) {
      toast.error(result.error, { position: 'top-center' });
      setOverrides((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  const commitTitle = () => {
    setEditingTitle(false);
    const trimmed = draftTitle.trim();
    if (!trimmed || trimmed === title) return;
    void save('title', trimmed, () => updateTaskTitle(task.id, trimmed));
  };

  const toggleAssignee = (userId: string) => {
    const next = assigneeIds.includes(userId)
      ? assigneeIds.filter((id) => id !== userId)
      : [...assigneeIds, userId];
    void save('assigneeIds', next, async () => {
      const result = await updateTaskAssignees(task.id, next);
      // Being put on a task follows it (I4).
      if (result.error === undefined && userId === currentUserId && next.includes(userId)) {
        markFollowing(queryClient, task.id, me);
      }
      return result;
    });
  };

  return (
    <>
      <SheetHeader className='pr-12 pb-2 flex-row items-start gap-1 space-y-0'>
        <div className='min-w-0 flex-1'>
        <CopyTaskIdentifier code={task.identifier} />
        {editingTitle ? (
          <input
            autoFocus
            aria-label='Task title'
            value={draftTitle}
            maxLength={255}
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.currentTarget.blur();
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setDraftTitle(title);
                setEditingTitle(false);
              }
            }}
            className='w-full rounded-md border border-input bg-background px-2 py-1 text-lg font-semibold focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring'
          />
        ) : readOnly ? (
          <SheetTitle className='px-2 py-1 text-lg font-semibold break-words'>{title}</SheetTitle>
        ) : (
          <SheetTitle asChild>
            <button
              type='button'
              title='Click to rename'
              onClick={() => {
                setDraftTitle(title);
                setEditingTitle(true);
              }}
              className='w-full text-left text-lg font-semibold hover:bg-muted px-2 py-1 rounded-md cursor-text break-words'>
              {title}
            </button>
          </SheetTitle>
        )}
        {task.internal && <InternalBadge className='ml-2' />}
        </div>
        <CopyTaskLink taskId={task.id} />
        {!readOnly && <FollowTaskButton taskId={task.id} me={me} />}
        {!readOnly && <TaskActionsMenu taskId={task.id} title={title} internal={Boolean(task.internal)} />}
      </SheetHeader>

      <div className='space-y-5 px-4 pb-6'>
        <TaskProperties
          statusId={statusId}
          statuses={statuses}
          priority={priority}
          due={due}
          assignees={assignees}
          assigneeOptions={assigneeOptions}
          onStatusChange={(next) =>
            save('statusId', next, () => updateTaskStatus({ taskId: task.id, statusId: next, projectId }))
          }
          onPriorityChange={(next) => save('priority', next, () => updateTaskPriority(task.id, next))}
          onDueChange={(next) => save('due', next, () => updateTaskDueDate(task.id, next.date, next.hasTime))}
          startDate={startDate}
          onStartDateChange={(next) => save('startDate', next, () => updateTaskStartDate(task.id, next))}
          onToggleAssignee={toggleAssignee}
          milestoneField={
            milestones.length === 0 ? undefined : !milestonesOn ? (
              currentMilestone ? (
                <span className='flex items-center gap-2 text-sm'>
                  {currentMilestone.name}
                  {!readOnly && (
                    <Button
                      variant='ghost'
                      size='sm'
                      className='h-7 px-2 text-xs text-muted-foreground'
                      onClick={() =>
                        void save('milestoneId', null, () => setTaskMilestone({ taskId: task.id, milestoneId: null }))
                      }>
                      Remove
                    </Button>
                  )}
                </span>
              ) : undefined
            ) : readOnly ? (
              <span className={currentMilestone ? 'text-sm' : 'text-sm text-muted-foreground'}>
                {currentMilestone?.name ?? 'None'}
              </span>
            ) : (
              <Select
                value={currentMilestone?.id ?? NO_MILESTONE}
                onValueChange={(v) => {
                  const next = v === NO_MILESTONE ? null : v;
                  void save('milestoneId', next, () => setTaskMilestone({ taskId: task.id, milestoneId: next }));
                }}>
                <SelectTrigger className='h-8 text-sm' aria-label='Milestone'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_MILESTONE}>No milestone</SelectItem>
                  {milestoneOptions.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                      {m.dueDate && <span className='text-muted-foreground'> · {formatDay(m.dueDate)}</span>}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )
          }
          labelsField={
            readOnly ? (
              labelIds.length > 0 ? (
                <LabelChips labels={labelIds.map((id) => labels.find((l) => l.id === id)).filter((l) => l !== undefined)} max={10} />
              ) : (
                <span className='text-sm text-muted-foreground'>None</span>
              )
            ) : (
            <LabelPicker
              projectId={projectId}
              available={labels}
              selectedIds={labelIds}
              onChange={(next) => save('labelIds', next, () => setTaskLabels({ taskId: task.id, labelIds: next }))}
            />
            )
          }
        />

        <TaskDescription
          taskId={task.id}
          value={description}
          onSave={(next) =>
            save('description', next.trim() || null, () =>
              updateTaskDescription({ taskId: task.id, description: next }),
            )
          }
        />

        <TaskChecklist taskId={task.id} items={task.checklist ?? []} />

        <TaskFiles
          taskId={task.id}
          files={task.files ?? []}
          currentUserId={currentUserId}
          viewerRole={mentionable.find((m) => m.id === currentUserId)?.role}
          // An internal task (C2): nothing on it is shared with, or asked of, the client.
          projectHasGuests={!task.internal && mentionable.some((m) => m.role === 'guest')}
        />

        <Separator />
        <TaskApproval
          taskId={task.id}
          viewerIsGuest={mentionable.some((m) => m.id === currentUserId && m.role === 'guest')}
          // An internal task (C2): nothing on it is shared with, or asked of, the client.
          projectHasGuests={!task.internal && mentionable.some((m) => m.role === 'guest')}
          everAsked={Boolean(task.approval)}
        />
        <TaskComments
          taskId={task.id}
          currentUserId={currentUserId}
          workspaceMembers={mentionable}
          taskInternal={Boolean(task.internal)}
        />
        <Separator />
        <TaskActivity taskId={task.id} />
        <Separator />

        {!readOnly && (
          <Button
            variant='ghost'
            size='sm'
            className='text-destructive hover:text-destructive'
            onClick={() => deleteTaskWithUndo({ id: task.id, title })}>
            <Trash2 />
            Delete task
          </Button>
        )}
      </div>
    </>
  );
}
