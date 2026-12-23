'use client';

import { PLAN_DETAILS } from '@/lib/plans';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { useState } from 'react';

const PRESETS = [3, 6, 10, 15];

const COMPETITORS = [
  { name: 'ClickUp', perSeat: 7 },
  { name: 'Linear', perSeat: 8 },
  { name: 'Asana', perSeat: 11 },
  { name: 'Monday.com', perSeat: 12 },
] as const;

const usd = (n: number) => `$${n.toLocaleString('en-US')}`;

/**
 * Interactive flat-vs-per-seat cost calculator using the shared numbers from
 * lib/plans.ts. Lets studios see how quickly per-seat pricing adds up.
 */
export function CostCalculator({ compact = false }: Readonly<{ compact?: boolean }>) {
  const [teamSize, setTeamSize] = useState(6);
  const [needClientPortal, setNeedClientPortal] = useState(true);

  const pro = PLAN_DETAILS.pro;
  const studio = PLAN_DETAILS.studio;
  const free = PLAN_DETAILS.free;

  const tidePlan =
    needClientPortal || (pro.maxMembers !== null && teamSize > pro.maxMembers)
      ? studio
      : free.maxMembers !== null && teamSize <= free.maxMembers
        ? free
        : pro;

  const tideMonthly = tidePlan.priceMonthly;
  const minCompetitor = Math.min(...COMPETITORS.map((c) => c.perSeat * teamSize));
  const maxCompetitor = Math.max(...COMPETITORS.map((c) => c.perSeat * teamSize));
  const minYearlySavings = Math.max(0, (minCompetitor - tideMonthly) * 12);
  const maxYearlySavings = Math.max(0, (maxCompetitor - tideMonthly) * 12);

  return (
    <div className='rounded-2xl border bg-card p-6 sm:p-8'>
      <div className='flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between'>
        <div className='max-w-md space-y-4'>
          <div className='space-y-1'>
            <p className='text-xs font-semibold uppercase tracking-wider text-primary'>Cost calculator</p>
            <h3 className='font-display text-2xl font-bold tracking-tight'>
              Skip the per-seat tax as your team grows
            </h3>
            <p className='text-sm text-muted-foreground'>
              Slide to your team size. Clients always join free on Studio and never add to your bill.
            </p>
          </div>

          <div className='space-y-2.5 pt-1'>
            <div className='flex items-baseline justify-between'>
              <label htmlFor='team-size-slider' className='text-sm font-medium'>
                Team members
              </label>
              <span className='font-display text-2xl font-bold tabular-nums'>
                {teamSize} {teamSize === 1 ? 'person' : 'people'}
              </span>
            </div>
            <input
              id='team-size-slider'
              type='range'
              min={1}
              max={25}
              value={teamSize}
              onChange={(e) => setTeamSize(Number(e.target.value))}
              className='h-2 w-full cursor-pointer accent-primary'
            />
            <div className='flex flex-wrap items-center gap-1.5'>
              {PRESETS.map((n) => (
                <button
                  key={n}
                  type='button'
                  onClick={() => setTeamSize(n)}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                    teamSize === n
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}>
                  {n} people
                </button>
              ))}
            </div>
          </div>

          <label className='flex cursor-pointer items-center gap-2.5 pt-1 text-sm'>
            <input
              type='checkbox'
              checked={needClientPortal}
              onChange={(e) => setNeedClientPortal(e.target.checked)}
              className='size-4 rounded accent-primary'
            />
            <span>Include client guests, approvals and workload (Studio)</span>
          </label>
        </div>

        <div className='flex-1 space-y-3 lg:max-w-lg'>
          {/* Tide highlight row */}
          <div className='rounded-xl border border-primary/40 bg-mist p-4'>
            <div className='flex items-baseline justify-between gap-4'>
              <div>
                <p className='font-semibold'>Tide {tidePlan.name}</p>
                <p className='text-xs text-mist-foreground'>Flat monthly price for your entire workspace</p>
              </div>
              <div className='text-right'>
                <p className='font-display text-3xl font-bold tabular-nums text-primary'>
                  {usd(tideMonthly)}
                  <span className='text-sm font-normal text-mist-foreground'>/mo</span>
                </p>
                <p className='text-xs text-mist-foreground'>{usd(tideMonthly * 12)}/year</p>
              </div>
            </div>
          </div>

          {/* Per-seat competitors */}
          <div className='divide-y rounded-xl border bg-background'>
            {COMPETITORS.map((c) => {
              const monthly = c.perSeat * teamSize;
              const pct = Math.min(100, Math.round((monthly / Math.max(maxCompetitor, 1)) * 100));
              return (
                <div key={c.name} className='px-4 py-3'>
                  <div className='flex items-baseline justify-between gap-4 text-sm'>
                    <span className='font-medium'>
                      {c.name}{' '}
                      <span className='font-normal text-muted-foreground'>({usd(c.perSeat)}/seat)</span>
                    </span>
                    <span className='font-semibold tabular-nums'>
                      {usd(monthly)}
                      <span className='font-normal text-muted-foreground'>/mo</span>
                    </span>
                  </div>
                  <div className='mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted'>
                    <div className='h-full rounded-full bg-muted-foreground/35' style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          {maxYearlySavings > 0 && (
            <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/60 px-4 py-3 text-sm'>
              <p className='text-muted-foreground'>
                Estimated savings:{' '}
                <span className='font-semibold text-foreground'>
                  {minYearlySavings > 0
                    ? `${usd(minYearlySavings)} to ${usd(maxYearlySavings)}/year`
                    : `up to ${usd(maxYearlySavings)}/year`}
                </span>
              </p>
              {!compact && (
                <Button asChild size='sm'>
                  <Link href='/register'>Start free trial</Link>
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
