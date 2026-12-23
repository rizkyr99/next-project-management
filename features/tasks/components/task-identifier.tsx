'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

/** Compact Linear-style task code badge (e.g. NP-1, GC-4). */
export function TaskIdentifier({
  code,
  className,
}: {
  code?: string | null;
  className?: string;
}) {
  if (!code) return null;
  return (
    <span
      data-testid='task-identifier'
      className={cn(
        'shrink-0 font-mono text-[11px] font-medium tracking-tight text-muted-foreground tabular-nums',
        className,
      )}>
      {code}
    </span>
  );
}

/** Clickable task identifier in the Task Detail header — copies the short code (e.g. "NP-1"). */
export function CopyTaskIdentifier({ code }: { code?: string | null }) {
  const [copied, setCopied] = useState(false);

  if (!code) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success(`Copied ${code}`, { position: 'top-center' });
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Could not copy task ID.', { position: 'top-center' });
    }
  };

  return (
    <button
      type='button'
      onClick={handleCopy}
      title={`Copy ${code}`}
      aria-label={`Copy task identifier ${code}`}
      data-testid='copy-task-identifier'
      className='ml-2 mb-0.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors'>
      <span>{code}</span>
      {copied ? <Check className='size-3 text-emerald-500' aria-hidden /> : <Copy className='size-3 opacity-60' aria-hidden />}
    </button>
  );
}
