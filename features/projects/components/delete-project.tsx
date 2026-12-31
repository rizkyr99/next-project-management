'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useResetOnOpen } from '@/hooks/use-reset-on-open';
import { Trash2 } from 'lucide-react';
import { unstable_rethrow } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { deleteProject } from '../actions';

/** Asks for the project's name before deleting it for good. */
export function DeleteProjectDialog({
  project,
  open,
  onOpenChange,
}: {
  project: { id: string; name: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [confirmation, setConfirmation] = useState('');
  const [isPending, startTransition] = useTransition();

  useResetOnOpen(open, () => setConfirmation(''));

  const remove = () =>
    startTransition(async () => {
      try {
        // Redirects on success.
        const result = await deleteProject({ projectId: project.id });
        if (result?.error !== undefined) toast.error(result.error, { position: 'top-center' });
      } catch (error) {
        unstable_rethrow(error);
        toast.error('Failed to delete project.', { position: 'top-center' });
      }
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete project</DialogTitle>
          <DialogDescription>
            This permanently deletes <span className='font-medium text-foreground'>{project.name}</span>{' '}
            with all of its columns, tasks, comments and files. This can&apos;t be undone.
          </DialogDescription>
        </DialogHeader>
        <div className='space-y-2'>
          <Label htmlFor={`confirm-project-${project.id}`}>
            Type <span className='font-semibold'>{project.name}</span> to confirm
          </Label>
          <Input
            id={`confirm-project-${project.id}`}
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            placeholder={project.name}
            autoComplete='off'
          />
        </div>
        <DialogFooter>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant='destructive'
            disabled={confirmation !== project.name || isPending}
            onClick={remove}>
            {isPending ? 'Deleting…' : 'Delete project'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Deletes an archived project from the Archived page. Owners and admins only (the server checks too). */
export function DeleteProjectButton({ project }: Readonly<{ project: { id: string; name: string } }>) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant='ghost'
        size='sm'
        aria-label={`Delete ${project.name}`}
        className='text-destructive hover:text-destructive'
        onClick={() => setOpen(true)}>
        <Trash2 />
        Delete
      </Button>
      <DeleteProjectDialog project={project} open={open} onOpenChange={setOpen} />
    </>
  );
}
