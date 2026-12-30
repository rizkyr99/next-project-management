'use client';

import { useLocale } from '@/components/locale-provider';
import { Button } from '@/components/ui/button';
import { MARKETING_COPY, type CompareCell } from '@/lib/i18n/marketing';
import { Check, Minus } from 'lucide-react';
import Link from 'next/link';
import { CostCalculator } from './cost-calculator';

function RenderCell({
  value,
  yesLabel,
  noLabel,
  highlight = false,
}: Readonly<{ value: CompareCell; yesLabel: string; noLabel: string; highlight?: boolean }>) {
  if (value === true) {
    return (
      <span className='inline-flex items-center justify-center'>
        <Check className={`size-4 ${highlight ? 'text-primary dark:text-blue-400' : 'text-foreground'}`} aria-label={yesLabel} />
      </span>
    );
  }
  if (value === false) {
    return (
      <span className='inline-flex items-center justify-center'>
        <Minus className='size-4 text-muted-foreground/50' aria-label={noLabel} />
      </span>
    );
  }
  return <span className={highlight ? 'font-semibold text-foreground' : 'text-muted-foreground'}>{value}</span>;
}

export function CompareContent() {
  const { locale } = useLocale();
  const t = MARKETING_COPY[locale].comparePage;

  return (
    <>
      <section className='mx-auto max-w-6xl px-4 pb-12 pt-14 sm:px-6 sm:pt-20'>
        <p className='text-xs font-semibold uppercase tracking-wider text-primary dark:text-blue-400'>{t.eyebrow}</p>
        <h1 className='font-display mt-3 max-w-[18ch] text-4xl font-bold tracking-[-0.035em] sm:text-6xl'>
          {t.title}
        </h1>
        <p className='mt-5 max-w-[62ch] text-lg leading-relaxed text-muted-foreground'>{t.subtitle}</p>
      </section>

      <section className='mx-auto max-w-6xl px-4 pb-20 sm:px-6'>
        <CostCalculator />
      </section>

      <section className='border-t bg-mist py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <div className='max-w-2xl space-y-2'>
            <h2 className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>{t.matrixTitle}</h2>
            <p className='text-sm text-mist-foreground'>{t.matrixSubtitle}</p>
          </div>

          <div className='mt-10 overflow-x-auto rounded-2xl border bg-background'>
            <table className='w-full min-w-[680px] border-collapse text-left text-sm'>
              <thead>
                <tr className='border-b bg-muted/40'>
                  <th className='px-4 py-3.5 font-semibold'>{t.capabilityHeader}</th>
                  <th className='bg-primary/5 px-4 py-3.5 font-semibold text-primary dark:text-blue-400'>Tide</th>
                  <th className='px-4 py-3.5 font-medium text-muted-foreground'>Linear</th>
                  <th className='px-4 py-3.5 font-medium text-muted-foreground'>Asana</th>
                  <th className='px-4 py-3.5 font-medium text-muted-foreground'>ClickUp</th>
                  <th className='px-4 py-3.5 font-medium text-muted-foreground'>Basecamp</th>
                </tr>
              </thead>
              <tbody className='divide-y'>
                {t.rows.map((row) => (
                  <tr key={row.label}>
                    <td className='px-4 py-3.5 font-medium'>{row.label}</td>
                    <td className='bg-primary/5 px-4 py-3.5'>
                      <RenderCell value={row.tide} yesLabel={t.yesLabel} noLabel={t.noLabel} highlight />
                    </td>
                    <td className='px-4 py-3.5'>
                      <RenderCell value={row.linear} yesLabel={t.yesLabel} noLabel={t.noLabel} />
                    </td>
                    <td className='px-4 py-3.5'>
                      <RenderCell value={row.asana} yesLabel={t.yesLabel} noLabel={t.noLabel} />
                    </td>
                    <td className='px-4 py-3.5'>
                      <RenderCell value={row.clickup} yesLabel={t.yesLabel} noLabel={t.noLabel} />
                    </td>
                    <td className='px-4 py-3.5'>
                      <RenderCell value={row.basecamp} yesLabel={t.yesLabel} noLabel={t.noLabel} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className='border-t py-20 sm:py-24'>
        <div className='mx-auto max-w-6xl px-4 sm:px-6'>
          <h2 className='font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl'>{t.fitTitle}</h2>
          <div className='mt-10 grid gap-6 md:grid-cols-3'>
            {t.tradeoffs.map((item) => (
              <div key={item.title} className='rounded-xl border bg-card p-6'>
                <h3 className='font-semibold'>{item.title}</h3>
                <p className='mt-2 text-sm leading-relaxed text-muted-foreground'>{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className='border-t bg-mist'>
        <div className='mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-16 sm:px-6 md:flex-row md:items-center md:justify-between'>
          <h2 className='font-display max-w-[24ch] text-3xl font-bold tracking-[-0.03em]'>{t.bottomTitle}</h2>
          <div className='flex flex-wrap gap-3'>
            <Button asChild size='lg'>
              <Link href='/register'>{t.startTrial}</Link>
            </Button>
            <Button asChild size='lg' variant='outline'>
              <Link href='/pricing'>{t.viewPricing}</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
