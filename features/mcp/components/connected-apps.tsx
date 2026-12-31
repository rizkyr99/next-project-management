'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import type { ReturnDestination } from '@/lib/oauth-consent';
import type { ConnectedApp } from '../connected-apps';
import { disconnectApp } from '../actions';

const formatDate = (date: Date) =>
  date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function where({ kind, label }: ReturnDestination) {
  if (kind === 'website') return label;
  return kind === 'device' ? `On a computer (${label})` : `Installed app (${label})`;
}

export function ConnectedApps({ apps }: Readonly<{ apps: ConnectedApp[] }>) {
  if (apps.length === 0) {
    return (
      <p className='text-sm text-muted-foreground'>
        No apps are connected.{' '}
        <Link href='/help/mcp' className='font-medium text-foreground underline underline-offset-4'>
          How to connect an AI app
        </Link>
      </p>
    );
  }
  return (
    <ul className='space-y-3'>
      {apps.map((app) => (
        <li key={app.clientId} className='flex flex-col items-start gap-3 rounded-md border px-4 py-3 sm:flex-row sm:items-center sm:justify-between'>
          <div className='min-w-0 text-sm'>
            <p className='font-medium break-words'>{app.name}</p>
            {app.destination && <p className='text-muted-foreground break-words'>{where(app.destination)}</p>}
            <p className='text-muted-foreground'>Connected {formatDate(app.connectedAt)}</p>
            <p className='text-muted-foreground'>Last active {formatDate(app.lastActiveAt)}</p>
          </div>
          <DisconnectButton app={app} />
        </li>
      ))}
    </ul>
  );
}

function DisconnectButton({ app }: Readonly<{ app: ConnectedApp }>) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const disconnect = () =>
    startTransition(async () => {
      try {
        const result = await disconnectApp({ clientId: app.clientId });
        if ('error' in result) {
          toast.error(result.error, { position: 'top-center' });
          return;
        }
        setOpen(false);
        toast.success(`${app.name} is disconnected`, { position: 'top-center' });
      } catch {
        toast.error('Something went wrong. Check your connection and try again.', { position: 'top-center' });
      }
    });

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant='outline' size='sm' aria-label={`Disconnect ${app.name}`}>
          Disconnect
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Disconnect {app.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            It loses access to Tide right away. What it already created or changed stays. To use it again, connect it
            again from the app.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <Button variant='destructive' onClick={disconnect} disabled={isPending}>
            {isPending ? 'Disconnecting…' : 'Disconnect'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
