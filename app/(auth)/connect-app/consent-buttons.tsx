'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { answerAppRequest } from '@/features/mcp/actions';

export function ConsentButtons({ consentCode }: { consentCode: string }) {
  const [pending, setPending] = useState<'allow' | 'cancel' | null>(null);
  const [answer, setAnswer] = useState<'allow' | 'cancel' | null>(null);
  const [gone, setGone] = useState(false);

  const respond = async (choice: 'allow' | 'cancel') => {
    setPending(choice);
    try {
      const result = await answerAppRequest({ consentCode, allow: choice === 'allow' });
      if ('error' in result) {
        toast.error(result.error, { position: 'top-center' });
        setPending(null);
        return;
      }
      if (!result.returnUrl) {
        setGone(true);
        return;
      }
      // Installed apps open outside the browser and leave this page showing.
      setAnswer(choice);
      window.location.assign(result.returnUrl);
    } catch {
      toast.error('Something went wrong. Check your connection and try again.', { position: 'top-center' });
      setPending(null);
    }
  };

  if (gone) {
    return (
      <p role='alert' className='rounded-md border bg-muted/50 px-3 py-2 text-center text-sm'>
        This request has expired or was already answered. To connect, go back to the app and connect again.
      </p>
    );
  }

  if (answer) {
    return (
      <p role='status' className='rounded-md border bg-muted/50 px-3 py-2 text-center text-sm'>
        {answer === 'allow' ? 'Allowed.' : 'Not allowed.'} Going back to the app. You can close this page if it stays
        open.
      </p>
    );
  }

  return (
    <div className='grid grid-cols-2 gap-2'>
      <Button variant='outline' onClick={() => respond('cancel')} disabled={pending !== null}>
        {pending === 'cancel' ? 'Cancelling…' : 'Cancel'}
      </Button>
      <Button onClick={() => respond('allow')} disabled={pending !== null}>
        {pending === 'allow' ? 'Allowing…' : 'Allow'}
      </Button>
    </div>
  );
}
