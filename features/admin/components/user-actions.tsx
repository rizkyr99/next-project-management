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
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { revokeUserSessions, verifyUserEmail } from '@/features/admin/actions';
import { CheckCircle2, LogOut, MoreHorizontal } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

export interface UserAdminActionsProps {
  userId: string;
  userEmail: string;
  emailVerified: boolean;
  isCurrentAdmin: boolean;
}

type ModalMode = 'verify' | 'revoke' | null;

export function UserAdminActions({
  userId,
  userEmail,
  emailVerified,
  isCurrentAdmin,
}: Readonly<UserAdminActionsProps>) {
  const router = useRouter();
  const [mode, setMode] = useState<ModalMode>(null);
  const [reason, setReason] = useState('');
  const [isPending, startTransition] = useTransition();

  const openModal = (next: ModalMode) => {
    setReason('');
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

  if (emailVerified && isCurrentAdmin) {
    return <span className='text-xs text-muted-foreground'>You</span>;
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant='ghost' size='icon-sm' aria-label={`Manage ${userEmail}`}>
            <MoreHorizontal className='size-4' />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end' className='w-48'>
          {!emailVerified && (
            <DropdownMenuItem onSelect={() => openModal('verify')}>
              <CheckCircle2 className='mr-2 size-4' aria-hidden />
              Mark email verified
            </DropdownMenuItem>
          )}
          {!isCurrentAdmin && (
            <DropdownMenuItem
              onSelect={() => openModal('revoke')}
              className='text-destructive focus:text-destructive'>
              <LogOut className='mr-2 size-4' aria-hidden />
              Revoke all sessions
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={mode === 'verify'} onOpenChange={(open) => !open && !isPending && setMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Verify user email?</DialogTitle>
            <DialogDescription>
              Marks <span className='font-medium text-foreground'>{userEmail}</span> as verified without clicking the
              verification email link.
            </DialogDescription>
          </DialogHeader>
          <form
            className='space-y-4'
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () => verifyUserEmail({ userId, reason: reason.trim() || null }),
                `Marked ${userEmail} as verified.`,
              );
            }}>
            <div className='space-y-2'>
              <Label htmlFor={`verify-reason-${userId}`}>Reason (optional)</Label>
              <Input
                id={`verify-reason-${userId}`}
                placeholder='e.g. Corporate mail filter blocked verification link'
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
                {isPending ? 'Verifying…' : 'Mark verified'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={mode === 'revoke'} onOpenChange={(open) => !open && !isPending && setMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke all sessions?</DialogTitle>
            <DialogDescription>
              Signs <span className='font-medium text-foreground'>{userEmail}</span> out on every device immediately.
            </DialogDescription>
          </DialogHeader>
          <form
            className='space-y-4'
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () => revokeUserSessions({ userId, reason: reason.trim() || null }),
                `Revoked all active sessions for ${userEmail}.`,
              );
            }}>
            <div className='space-y-2'>
              <Label htmlFor={`revoke-reason-${userId}`}>Reason (optional)</Label>
              <Input
                id={`revoke-reason-${userId}`}
                placeholder='e.g. Compromised account / support request'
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
                {isPending ? 'Revoking…' : 'Revoke sessions'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
