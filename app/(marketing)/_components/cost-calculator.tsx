'use client';

import { useLocale } from '@/components/locale-provider';
import { Button } from '@/components/ui/button';
import { PER_SEAT_USD, toIdr, usd } from '@/lib/competitor-prices';
import { MARKETING_COPY } from '@/lib/i18n/marketing';
import { PLAN_DETAILS } from '@/lib/plans';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { useState } from 'react';

const PRESETS = [3, 6, 10, 15];

const COMPETITORS = [
  { name: 'ClickUp', perSeatUsd: PER_SEAT_USD.clickup },
  { name: 'Monday.com', perSeatUsd: PER_SEAT_USD.monday },
  { name: 'Linear', perSeatUsd: PER_SEAT_USD.linear },
  { name: 'Asana', perSeatUsd: PER_SEAT_USD.asana },
].map((c) => ({ ...c, perSeatIdr: toIdr(c.perSeatUsd) }));

const fmtMoney = (amount: number, locale: 'en' | 'id') =>
  locale === 'id' ? `Rp ${amount.toLocaleString('id-ID')}` : usd(amount);

/**
 * Interactive flat-vs-per-seat cost calculator using the shared numbers from
 * lib/plans.ts, localized in USD (en) or IDR (id).
 */
export function CostCalculator({ compact = false }: Readonly<{ compact?: boolean }>) {
  const { locale } = useLocale();
  const t = MARKETING_COPY[locale].calculator;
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

  const tideMonthly = locale === 'id' ? tidePlan.priceMonthlyIdr : tidePlan.priceMonthly;
  const competitorTotals = COMPETITORS.map((c) => (locale === 'id' ? c.perSeatIdr : c.perSeatUsd) * teamSize);
  const minCompetitor = Math.min(...competitorTotals);
  const maxCompetitor = Math.max(...competitorTotals);
  const minYearlySavings = Math.max(0, (minCompetitor - tideMonthly) * 12);
  const maxYearlySavings = Math.max(0, (maxCompetitor - tideMonthly) * 12);

  return (
    <div className='rounded-2xl border bg-card p-6 sm:p-8'>
      <div className='flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between'>
        <div className='max-w-md space-y-4'>
          <div className='space-y-1'>
            <p className='text-xs font-semibold uppercase tracking-wider text-primary dark:text-blue-400'>{t.eyebrow}</p>
            <h3 className='font-display text-2xl font-bold tracking-tight'>{t.title}</h3>
            <p className='text-sm text-muted-foreground'>{t.subtitle}</p>
          </div>

          <div className='space-y-2.5 pt-1'>
            <div className='flex items-baseline justify-between'>
              <label htmlFor='team-size-slider' className='text-sm font-medium'>
                {t.teamMembersLabel}
              </label>
              <span className='font-display text-2xl font-bold tabular-nums'>
                {teamSize} {teamSize === 1 ? t.person : t.people}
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
                      ? 'border-primary bg-primary/10 text-primary dark:text-blue-400'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}>
                  {n} {t.presetSuffix}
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
            <span>{t.includeClientPortal}</span>
          </label>
        </div>

        <div className='flex-1 space-y-3 lg:max-w-lg'>
          <div className='rounded-xl border border-primary/40 bg-mist p-4'>
            <div className='flex items-baseline justify-between gap-4'>
              <div>
                <p className='font-semibold'>Tide {tidePlan.name}</p>
                <p className='text-xs text-mist-foreground'>{t.tideSubtitle}</p>
              </div>
              <div className='text-right'>
                <p className='font-display whitespace-nowrap text-2xl font-bold tabular-nums text-primary dark:text-blue-400 sm:text-3xl'>
                  {fmtMoney(tideMonthly, locale)}
                  <span className='text-sm font-normal text-mist-foreground'>{t.perMonth}</span>
                </p>
                <p className='text-xs text-mist-foreground'>
                  {fmtMoney(tideMonthly * 12, locale)}
                  {t.perYear}
                </p>
              </div>
            </div>
          </div>

          <div className='divide-y rounded-xl border bg-background'>
            {COMPETITORS.map((c) => {
              const unit = locale === 'id' ? c.perSeatIdr : c.perSeatUsd;
              const monthly = unit * teamSize;
              const pct = Math.min(100, Math.round((monthly / Math.max(maxCompetitor, 1)) * 100));
              return (
                <div key={c.name} className='px-4 py-3'>
                  <div className='flex items-baseline justify-between gap-4 text-sm'>
                    <span className='font-medium'>
                      {c.name}{' '}
                      <span className='font-normal text-muted-foreground'>
                        ({fmtMoney(unit, locale)}
                        {t.perSeatLabel})
                      </span>
                    </span>
                    <span className='font-semibold tabular-nums'>
                      {fmtMoney(monthly, locale)}
                      <span className='font-normal text-muted-foreground'>{t.perMonth}</span>
                    </span>
                  </div>
                  <div className='mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted'>
                    <div className='h-full rounded-full bg-muted-foreground/35' style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className='text-xs text-muted-foreground'>{t.pricesNote}</p>

          {maxYearlySavings > 0 && (
            <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/60 px-4 py-3 text-sm'>
              <p className='text-muted-foreground'>
                {t.estimatedSavings}{' '}
                <span className='font-semibold text-foreground'>
                  {minYearlySavings > 0
                    ? `${fmtMoney(minYearlySavings, locale)} ${t.to} ${fmtMoney(maxYearlySavings, locale)}${t.perYear}`
                    : `${t.upTo} ${fmtMoney(maxYearlySavings, locale)}${t.perYear}`}
                </span>
              </p>
              {!compact && (
                <Button asChild size='sm'>
                  <Link href='/register'>{t.startTrial}</Link>
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
