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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  clearWorkspacePlanOverride,
  endWorkspaceTrial,
  extendWorkspaceTrial,
  setWorkspacePlanOverride,
} from '@/features/admin/actions';
import { CalendarClock, MoreHorizontal, ShieldCheck, ShieldOff, XCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

export interface WorkspaceAdminActionsProps {
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  planOverride: string | null;
  planOverrideEndsAt: string | null;
  planOverrideNote: string | null;
  onTrial: boolean;
}

type ModalMode = 'override' | 'clearOverride' | 'extendTrial' | 'endTrial' | null;

function toDateInputValue(iso: string | null): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

export function WorkspaceAdminActions(props: Readonly<WorkspaceAdminActionsProps>) {
  const { workspaceId, workspaceName, workspaceSlug, planOverride, planOverrideEndsAt, planOverrideNote, onTrial } =
    props;
  const router = useRouter();
  const [mode, setMode] = useState<ModalMode>(null);
  const [isPending, startTransition] = useTransition();

  // Plan override form state
  const [plan, setPlan] = useState<'pro' | 'studio'>(planOverride === 'pro' ? 'pro' : 'studio');
  const [expiresAt, setExpiresAt] = useState(toDateInputValue(planOverrideEndsAt));
  const [note, setNote] = useState(planOverrideNote ?? '');

  // Trial / reason form state
  const [days, setDays] = useState('14');
  const [reason, setReason] = useState('');

  const openModal = (next: ModalMode) => {
    if (next === 'override') {
      setPlan(planOverride === 'pro' ? 'pro' : 'studio');
      setExpiresAt(toDateInputValue(planOverrideEndsAt));
      setNote(planOverrideNote ?? '');
    } else if (next === 'extendTrial') {
      setDays('14');
      setReason('');
    } else {
      setReason('');
    }
    setMode(next);
  };

  const run = (fn: () => Promise<{ error?: string }>, successMsg: string) =>
    startTransition(async () => {
      const res = await fn();
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(successMsg);
      setMode(null);
      router.refresh();
    });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant='ghost' size='icon-sm' aria-label={`Manage ${workspaceName}`}>
            <MoreHorizontal className='size-4' />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end' className='w-52'>
          <DropdownMenuItem onSelect={() => openModal('override')}>
            <ShieldCheck className='mr-2 size-4' aria-hidden />
            {planOverride ? 'Edit plan override' : 'Grant plan override'}
          </DropdownMenuItem>
          {planOverride && (
            <DropdownMenuItem onSelect={() => openModal('clearOverride')}>
              <ShieldOff className='mr-2 size-4' aria-hidden />
              Clear plan override
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => openModal('extendTrial')}>
            <CalendarClock className='mr-2 size-4' aria-hidden />
            Extend trial
          </DropdownMenuItem>
          {onTrial && (
            <DropdownMenuItem
              onSelect={() => openModal('endTrial')}
              className='text-destructive focus:text-destructive'>
              <XCircle className='mr-2 size-4' aria-hidden />
              End trial now
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Set / Edit Plan Override */}
      <Dialog open={mode === 'override'} onOpenChange={(open) => !open && !isPending && setMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{planOverride ? 'Edit plan override' : 'Grant plan override'}</DialogTitle>
            <DialogDescription>
              Unlock a paid tier for <span className='font-medium text-foreground'>{workspaceName}</span> (
              <code>{workspaceSlug}</code>) without creating a Polar subscription.
            </DialogDescription>
          </DialogHeader>
          <form
            className='space-y-4'
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () =>
                  setWorkspacePlanOverride({
                    workspaceId,
                    plan,
                    expiresAt: expiresAt.trim() || null,
                    note: note.trim() || null,
                  }),
                `Updated plan override for ${workspaceName}.`,
              );
            }}>
            <div className='space-y-2'>
              <Label htmlFor={`override-plan-${workspaceId}`}>Plan</Label>
              <Select value={plan} onValueChange={(v) => setPlan(v as 'pro' | 'studio')} disabled={isPending}>
                <SelectTrigger id={`override-plan-${workspaceId}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='studio'>Studio (unlimited members, 100 GB, all features)</SelectItem>
                  <SelectItem value='pro'>Pro (up to 8 members, 25 GB)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className='space-y-2'>
              <Label htmlFor={`override-expires-${workspaceId}`}>Expiry date (optional)</Label>
              <Input
                id={`override-expires-${workspaceId}`}
                type='date'
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                disabled={isPending}
              />
              <p className='text-xs text-muted-foreground'>Leave empty for permanent access (e.g., internal team).</p>
            </div>
            <div className='space-y-2'>
              <Label htmlFor={`override-note-${workspaceId}`}>Note / reason</Label>
              <Input
                id={`override-note-${workspaceId}`}
                placeholder='e.g. Internal workspace, beta partner, launch comp'
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={240}
                disabled={isPending}
              />
            </div>
            <DialogFooter>
              <Button type='button' variant='outline' onClick={() => setMode(null)} disabled={isPending}>
                Cancel
              </Button>
              <Button type='submit' disabled={isPending}>
                {isPending ? 'Saving…' : 'Save override'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Clear Plan Override */}
      <Dialog open={mode === 'clearOverride'} onOpenChange={(open) => !open && !isPending && setMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear plan override?</DialogTitle>
            <DialogDescription>
              <span className='font-medium text-foreground'>{workspaceName}</span> will fall back to its Polar
              subscription, active trial, or the Free plan. Nothing is deleted.
            </DialogDescription>
          </DialogHeader>
          <form
            className='space-y-4'
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () => clearWorkspacePlanOverride({ workspaceId, reason: reason.trim() || null }),
                `Cleared plan override for ${workspaceName}.`,
              );
            }}>
            <div className='space-y-2'>
              <Label htmlFor={`clear-reason-${workspaceId}`}>Reason (optional)</Label>
              <Input
                id={`clear-reason-${workspaceId}`}
                placeholder='Why is this override being removed?'
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={240}
                disabled={isPending}
              />
            </div>
            <DialogFooter>
              <Button type='button' variant='outline' onClick={() => setMode(null)} disabled={isPending}>
                Cancel
              </Button>
              <Button type='submit' variant='destructive' disabled={isPending}>
                {isPending ? 'Clearing…' : 'Clear override'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Extend Trial */}
      <Dialog open={mode === 'extendTrial'} onOpenChange={(open) => !open && !isPending && setMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Extend Studio trial</DialogTitle>
            <DialogDescription>
              Adds days from today (or from the current trial end date if still active) for{' '}
              <span className='font-medium text-foreground'>{workspaceName}</span>.
            </DialogDescription>
          </DialogHeader>
          <form
            className='space-y-4'
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () => extendWorkspaceTrial({ workspaceId, days: Number(days), reason: reason.trim() || null }),
                `Extended trial for ${workspaceName} by ${days} days.`,
              );
            }}>
            <div className='space-y-2'>
              <Label htmlFor={`trial-days-${workspaceId}`}>Days to add</Label>
              <div className='flex items-center gap-2'>
                <Input
                  id={`trial-days-${workspaceId}`}
                  type='number'
                  min={1}
                  max={365}
                  value={days}
                  onChange={(e) => setDays(e.target.value)}
                  disabled={isPending}
                  className='w-28'
                />
                {[7, 14, 30].map((preset) => (
                  <Button
                    key={preset}
                    type='button'
                    variant={days === String(preset) ? 'secondary' : 'outline'}
                    size='sm'
                    onClick={() => setDays(String(preset))}
                    disabled={isPending}>
                    +{preset}d
                  </Button>
                ))}
              </div>
            </div>
            <div className='space-y-2'>
              <Label htmlFor={`trial-reason-${workspaceId}`}>Reason (optional)</Label>
              <Input
                id={`trial-reason-${workspaceId}`}
                placeholder='e.g. Evaluating with client team'
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={240}
                disabled={isPending}
              />
            </div>
            <DialogFooter>
              <Button type='button' variant='outline' onClick={() => setMode(null)} disabled={isPending}>
                Cancel
              </Button>
              <Button type='submit' disabled={isPending}>
                {isPending ? 'Extending…' : 'Extend trial'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* End Trial */}
      <Dialog open={mode === 'endTrial'} onOpenChange={(open) => !open && !isPending && setMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>End Studio trial now?</DialogTitle>
            <DialogDescription>
              <span className='font-medium text-foreground'>{workspaceName}</span> will immediately move to Free unless
              it has a paid subscription or plan override.
            </DialogDescription>
          </DialogHeader>
          <form
            className='space-y-4'
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () => endWorkspaceTrial({ workspaceId, reason: reason.trim() || null }),
                `Ended trial for ${workspaceName}.`,
              );
            }}>
            <div className='space-y-2'>
              <Label htmlFor={`end-trial-reason-${workspaceId}`}>Reason (optional)</Label>
              <Input
                id={`end-trial-reason-${workspaceId}`}
                placeholder='Why is this trial ending early?'
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={240}
                disabled={isPending}
              />
            </div>
            <DialogFooter>
              <Button type='button' variant='outline' onClick={() => setMode(null)} disabled={isPending}>
                Cancel
              </Button>
              <Button type='submit' variant='destructive' disabled={isPending}>
                {isPending ? 'Ending…' : 'End trial'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
