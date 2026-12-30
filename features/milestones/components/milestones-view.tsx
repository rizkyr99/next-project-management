'use client';

import { EmptyState } from '@/components/empty-state';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useUpgrade } from '@/features/billing/components/upgrade';
import { statusDotClass } from '@/features/projects/status-colors';
import { useReadOnly } from '@/features/projects/read-only';
import { TaskIdentifier } from '@/features/tasks/components/task-identifier';
import type { TaskData } from '@/features/tasks/components/task-meta';
import { dayKey, formatDay } from '@/features/tasks/due';
import { usePendingDeletes } from '@/features/tasks/pending-deletes';
import { matchesFilters } from '@/features/tasks/filters';
import { useTaskFilters } from '@/features/tasks/use-task-filters';
import { openTask } from '@/features/tasks/task-link';
import { useResetOnOpen } from '@/hooks/use-reset-on-open';
import { upgradeReasonFor } from '@/lib/plans';
import { cn } from '@/lib/utils';
import { Check, Flag, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, useTransition, type ReactNode } from 'react';
import { toast } from 'sonner';
import { createMilestone, deleteMilestone, updateMilestone } from '../actions';
import { useProjectMilestones } from '../context';
import { milestoneProgress, type MilestoneProgress } from '../progress';
import type { MilestoneInfo } from '../schema';

type ViewTask = TaskData & { milestoneId?: string | null; statusName: string; statusColor: string | null; done: boolean };

interface MilestonesViewProps {
  currentUserId?: string;
  project: {
    id: string;
    statuses: { id: string; name: string; color?: string | null; tasks: (TaskData & { milestoneId?: string | null })[] }[];
  };
}

/**
 * The project's milestones: phases with a date, each showing how many of
 * its tasks are done. The team adds and edits them here and puts tasks in
 * them from the task panel; clients see the same progress, read-only.
 */
export function MilestonesView({ project, currentUserId = '' }: Readonly<MilestonesViewProps>) {
  const { canUse, openUpgrade } = useUpgrade();
  const milestones = useProjectMilestones();
  if (!canUse('milestones') && milestones.length > 0) {
    // A downgraded workspace keeps its milestones visible, to tidy up: delete only.
    return (
      <Milestones
        project={project}
        currentUserId={currentUserId}
        cleanupOnly
        notice={
          <div className='flex flex-wrap items-center gap-3 rounded-lg border bg-muted/40 px-4 py-3 text-sm'>
            <p className='mr-auto text-muted-foreground'>
              Milestones are part of Pro. You can still delete these, or take tasks out of them.
            </p>
            <Button size='sm' variant='outline' onClick={() => openUpgrade('milestones')}>
              See what Pro adds
            </Button>
          </div>
        }
      />
    );
  }
  if (!canUse('milestones')) {
    return (
      <div className='flex flex-col items-start gap-3 p-8'>
        <Flag className='size-6 text-muted-foreground' aria-hidden />
        <h2 className='text-lg font-semibold'>Plan the project in phases</h2>
        <p className='max-w-[52ch] text-sm text-muted-foreground'>
          Split the work into milestones like Design, Build and Launch, each with a date, and see how far along each
          one is. Milestones are part of Pro.
        </p>
        <Button onClick={() => openUpgrade('milestones')}>See what Pro adds</Button>
      </div>
    );
  }
  return <Milestones project={project} currentUserId={currentUserId} />;
}

function Milestones({
  project,
  currentUserId = '',
  cleanupOnly = false,
  notice,
}: Readonly<MilestonesViewProps & { cleanupOnly?: boolean; notice?: ReactNode }>) {
  const milestones = useProjectMilestones();
  const readOnly = useReadOnly();
  // The page's task filters narrow each milestone's task list; progress always counts every task.
  const { filters, active: filtering } = useTaskFilters();
  const matches = (t: ViewTask) => !filtering || matchesFilters(t, filters, { currentUserId });
  const hidden = usePendingDeletes();
  const [adding, setAdding] = useState(false);
  const today = dayKey(new Date());

  const tasks = useMemo<ViewTask[]>(
    () =>
      project.statuses.flatMap((s, i) =>
        s.tasks
          .filter((t) => !hidden.has(t.id))
          .map((t) => ({
            ...t,
            statusName: s.name,
            statusColor: s.color ?? null,
            done: i === project.statuses.length - 1,
          })),
      ),
    [project.statuses, hidden],
  );
  const rows = useMemo(() => milestoneProgress(milestones, tasks, today), [milestones, tasks, today]);
  const withoutMilestone = tasks.filter((t) => !t.milestoneId || !milestones.some((m) => m.id === t.milestoneId)).length;

  const addButton = !readOnly && !cleanupOnly && (
    <Button size='sm' onClick={() => setAdding(true)}>
      <Plus />
      Add milestone
    </Button>
  );

  return (
    <div className='flex flex-1 flex-col gap-4 overflow-y-auto p-4'>
      {notice}
      {rows.length === 0 ? (
        <EmptyState icon={Flag} title='No milestones yet' className='flex-1' action={addButton}>
          {readOnly
            ? 'The team hasn’t split this project into milestones yet.'
            : 'Split the project into phases like Design, Build and Launch, each with a date. Then pick a milestone on each task.'}
        </EmptyState>
      ) : (
        <>
          <div className='flex flex-wrap items-center gap-2'>
            <h2 className='mr-auto text-base font-semibold'>
              Milestones <span className='font-normal text-muted-foreground tabular-nums'>({rows.length})</span>
            </h2>
            {addButton}
          </div>
          <ol className='space-y-3'>
            {rows.map((row) => (
              <MilestoneCard
                key={row.milestone.id}
                row={row}
                readOnly={readOnly}
                canEdit={!cleanupOnly}
                shown={row.tasks.filter(matches)}
              />
            ))}
          </ol>
          {withoutMilestone > 0 && (
            <p className='text-xs text-muted-foreground'>
              {withoutMilestone === 1 ? '1 task isn’t' : `${withoutMilestone} tasks aren’t`} in a milestone.
              {!readOnly && !cleanupOnly && ' Open a task to pick one.'}
            </p>
          )}
        </>
      )}
      {!readOnly && !cleanupOnly && <MilestoneDialog projectId={project.id} open={adding} onOpenChange={setAdding} />}
    </div>
  );
}

function MilestoneCard({
  row,
  readOnly,
  canEdit,
  shown,
}: Readonly<{
  row: MilestoneProgress<ViewTask>;
  readOnly: boolean;
  /** False on a plan without milestones: delete is all that's offered. */
  canEdit: boolean;
  /** Its tasks that match the page's filters. */
  shown: ViewTask[];
}>) {
  const { milestone, tasks, done, total, complete, late } = row;
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [isPending, start] = useTransition();
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  const headingId = `milestone-${milestone.id}`;

  return (
    <li aria-labelledby={headingId} className='rounded-lg border bg-card'>
      <div className='flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3'>
        <span
          aria-hidden
          className={cn(
            'flex size-4 shrink-0 rotate-45 items-center justify-center rounded-[3px] border-2',
            complete ? 'border-emerald-600 bg-emerald-600' : late ? 'border-destructive' : 'border-primary',
          )}>
          {complete && <Check className='size-2.5 -rotate-45 text-white' strokeWidth={4} />}
        </span>
        <div className='min-w-0 flex-1'>
          <h3 id={headingId} className='truncate text-sm font-semibold'>
            {milestone.name}
          </h3>
          <p className={cn('text-xs text-muted-foreground', late && 'text-destructive')}>
            {milestone.dueDate ? `Due ${formatDay(milestone.dueDate)}` : 'No date'}
            {complete ? ' · Done' : late ? ' · Late' : ''}
          </p>
        </div>
        <div className='flex w-full items-center gap-2 sm:w-56'>
          <div
            role='progressbar'
            aria-label={`${milestone.name} progress`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-valuetext={`${done} of ${total} tasks done`}
            className='h-1.5 flex-1 overflow-hidden rounded-full bg-muted'>
            <div
              className={cn('h-full rounded-full', complete ? 'bg-emerald-600' : late ? 'bg-destructive' : 'bg-primary')}
              style={{ width: `${percent}%` }}
            />
          </div>
          <span className='shrink-0 text-xs tabular-nums text-muted-foreground'>
            {done} of {total} done
          </span>
        </div>
        {!readOnly && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant='ghost' size='icon' className='size-8' aria-label={`${milestone.name} actions`} disabled={isPending}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end'>
              {canEdit && (
                <DropdownMenuItem onSelect={() => setEditing(true)}>
                  <Pencil />
                  Edit
                </DropdownMenuItem>
              )}
              <DropdownMenuItem variant='destructive' onSelect={() => setConfirming(true)}>
                <Trash2 />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {shown.length > 0 ? (
        <ul className='border-t'>
          {shown.map((t) => (
            <li key={t.id}>
              <button
                type='button'
                onClick={() => openTask(t.id)}
                className='flex w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring'>
                <span className={cn('size-2 shrink-0 rounded-full', statusDotClass(t.statusColor))} aria-hidden />
                <TaskIdentifier code={t.identifier} className='text-[11px]' />
                <span className={cn('min-w-0 flex-1 truncate', t.done && 'text-muted-foreground line-through')}>
                  {t.title}
                </span>
                <span className='shrink-0 text-xs text-muted-foreground'>{t.statusName}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className='border-t px-4 py-2.5 text-xs text-muted-foreground'>
          {tasks.length > 0
            ? 'None of its tasks match the filters.'
            : `No tasks yet.${!readOnly && canEdit ? ' Open a task and pick this milestone.' : ''}`}
        </p>
      )}

      {!readOnly && (
        <>
          {canEdit && <MilestoneDialog milestone={milestone} open={editing} onOpenChange={setEditing} />}
          <AlertDialog open={confirming} onOpenChange={setConfirming}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete “{milestone.name}”?</AlertDialogTitle>
                <AlertDialogDescription>
                  {total > 0
                    ? `Its ${total === 1 ? 'task stays' : `${total} tasks stay`} in the project, without a milestone.`
                    : 'No task is in it.'}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className='bg-destructive text-white hover:bg-destructive/90'
                  onClick={() =>
                    start(async () => {
                      const result = await deleteMilestone({ milestoneId: milestone.id });
                      if (result.error !== undefined) toast.error(result.error, { position: 'top-center' });
                      else toast.success('Milestone deleted', { position: 'top-center' });
                    })
                  }>
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </li>
  );
}

/** Add a milestone (with `projectId`) or edit one (with `milestone`). */
function MilestoneDialog({
  projectId,
  milestone,
  open,
  onOpenChange,
}: Readonly<{
  projectId?: string;
  milestone?: MilestoneInfo;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}>) {
  const [name, setName] = useState(milestone?.name ?? '');
  const [dueDate, setDueDate] = useState(milestone?.dueDate ?? '');
  const [isPending, start] = useTransition();
  const { openUpgrade } = useUpgrade();
  const fieldId = milestone?.id ?? 'new';

  useResetOnOpen(open, () => {
    setName(milestone?.name ?? '');
    setDueDate(milestone?.dueDate ?? '');
  });

  const trimmed = name.trim();
  const save = () =>
    start(async () => {
      const values = { name: trimmed, dueDate: dueDate || null };
      const result = milestone
        ? await updateMilestone({ milestoneId: milestone.id, ...values })
        : await createMilestone({ projectId: projectId!, ...values });
      if (result.error !== undefined) {
        const reason = upgradeReasonFor(result.error);
        if (reason) openUpgrade(reason);
        else toast.error(result.error, { position: 'top-center' });
        return;
      }
      toast.success(milestone ? 'Milestone saved' : 'Milestone added', { position: 'top-center' });
      onOpenChange(false);
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{milestone ? 'Edit milestone' : 'Add a milestone'}</DialogTitle>
          <DialogDescription>A phase or checkpoint, like “Design sign-off” or “Beta”.</DialogDescription>
        </DialogHeader>
        <form
          className='space-y-4'
          onSubmit={(e) => {
            e.preventDefault();
            if (trimmed) save();
          }}>
          <div className='space-y-2'>
            <Label htmlFor={`milestone-name-${fieldId}`}>Name</Label>
            <Input
              id={`milestone-name-${fieldId}`}
              value={name}
              maxLength={100}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>
          <div className='space-y-2'>
            <Label htmlFor={`milestone-date-${fieldId}`}>Date</Label>
            <Input
              id={`milestone-date-${fieldId}`}
              type='date'
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className='w-full sm:w-48'
            />
          </div>
          <DialogFooter>
            <Button type='button' variant='outline' onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type='submit' disabled={!trimmed || isPending}>
              {milestone ? 'Save' : 'Add milestone'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
