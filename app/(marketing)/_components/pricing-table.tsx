'use client';

import { useLocale } from '@/components/locale-provider';
import { Button } from '@/components/ui/button';
import { formatPlanPrice } from '@/lib/i18n/locale';
import { MARKETING_COPY } from '@/lib/i18n/marketing';
import { formatBytes, PLAN_DETAILS, PLAN_ORDER, type PlanName } from '@/lib/plans';
import { Check } from 'lucide-react';
import Link from 'next/link';

/**
 * Prices, limits and features come from lib/plans.ts, localized into USD (en)
 * or IDR (id) to match Polar's multi-currency catalog.
 */
export function PricingTable({ headingLevel = 'h3' }: Readonly<{ headingLevel?: 'h2' | 'h3' }>) {
  const { locale } = useLocale();
  const t = MARKETING_COPY[locale].pricingTable;
  const Heading = headingLevel;

  const includes = (key: PlanName) => {
    if (key === 'free') return t.includedInFree;
    if (key === 'pro') return [t.everythingInFree, ...t.proFeatures];
    return [t.everythingInPro, ...t.studioFeatures];
  };

  return (
    <div className='grid gap-px overflow-hidden rounded-2xl border bg-border md:grid-cols-3'>
      {PLAN_ORDER.map((key) => {
        const plan = PLAN_DETAILS[key];
        const featured = key === 'studio';
        return (
          <section
            key={key}
            aria-labelledby={`plan-${key}`}
            className={`flex flex-col gap-6 bg-background p-6 sm:p-8 ${featured ? 'md:bg-mist [&_.text-muted-foreground]:md:text-mist-foreground' : ''}`}>
            <div className='space-y-1'>
              <Heading id={`plan-${key}`} className='font-display text-xl font-bold tracking-tight'>
                {plan.name}
              </Heading>
              <p className='text-sm text-muted-foreground'>{t.taglines[key]}</p>
            </div>
            <p className='flex flex-wrap items-baseline gap-1.5'>
              <span
                className={`font-display font-bold tracking-[-0.04em] ${locale === 'id' && plan.priceMonthlyIdr > 0 ? 'text-4xl' : 'text-5xl'}`}>
                {formatPlanPrice(plan, locale)}
              </span>
              <span className='text-sm text-muted-foreground'>
                {plan.priceMonthly === 0 ? t.forever : t.perWorkspaceMonth}
              </span>
            </p>
            <div>
              <p className='font-medium'>{t.memberLimit(plan.maxMembers)}</p>
              <p className='text-sm text-muted-foreground'>
                {key === 'studio' ? t.clientsJoinFree : ''}
                {t.storageLimit(formatBytes(plan.storageBytes))}
              </p>
            </div>
            <ul className='space-y-2.5 text-sm text-muted-foreground'>
              {includes(key).map((item) => (
                <li key={item} className='flex gap-2'>
                  <Check className='mt-0.5 size-4 shrink-0 text-primary dark:text-blue-400' aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
            <Button asChild variant={featured ? 'default' : 'outline'} className='mt-auto'>
              <Link href='/register'>{key === 'free' ? t.signUpFree : t.tryFree(plan.name)}</Link>
            </Button>
          </section>
        );
      })}
    </div>
  );
}
