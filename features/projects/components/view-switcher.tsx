'use client';

import { Button } from '@/components/ui/button';
import { CalendarDays, ChartGantt, Flag, Kanban, List, Table } from 'lucide-react';
import { ProBadge, useUpgrade } from '@/features/billing/components/upgrade';
import { useSearchParams } from 'next/navigation';
import { parseView, setView, type View } from '../view';

const views: { id: View; label: string; icon: typeof Kanban }[] = [
  { id: 'board', label: 'Board', icon: Kanban },
  { id: 'list', label: 'List', icon: List },
  { id: 'table', label: 'Table', icon: Table },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'timeline', label: 'Timeline', icon: ChartGantt },
  { id: 'milestones', label: 'Milestones', icon: Flag },
];

export function ViewSwitcher() {
  const currentView = parseView(useSearchParams().get('view'));
  // B4: the calendar and milestones are Pro; on Free their buttons are marked and open an upgrade panel.
  const { canUse } = useUpgrade();

  return (
    <div role='group' aria-label='View' className='flex max-w-full items-center gap-0.5 overflow-x-auto'>
      {views.map(({ id, label, icon: Icon }) => {
        const active = currentView === id;
        return (
          <Button
            key={id}
            variant='ghost'
            size='sm'
            aria-pressed={active}
            className={
              active
                ? 'h-8 shrink-0 gap-1.5 rounded-md bg-secondary px-2.5 text-xs font-medium text-foreground hover:bg-secondary'
                : 'h-8 shrink-0 gap-1.5 rounded-md px-2.5 text-xs font-normal text-muted-foreground hover:bg-muted/60 hover:text-foreground'
            }
            onClick={() => setView(id)}>
            <Icon className='size-3.5' />
            <span>{label}</span>
            {(id === 'calendar' || id === 'milestones') && !canUse(id) && <ProBadge />}
          </Button>
        );
      })}
    </div>
  );
}
