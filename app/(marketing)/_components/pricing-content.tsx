'use client';

import { useLocale } from '@/components/locale-provider';
import { Button } from '@/components/ui/button';
import { MARKETING_COPY } from '@/lib/i18n/marketing';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { PricingTable } from './pricing-table';

export function PricingContent() {
  const { locale } = useLocale();
  const t = MARKETING_COPY[locale].pricingPage;

  return (
    <div className='mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24'>
      <h1 className='font-display text-4xl font-bold tracking-[-0.035em] sm:text-5xl'>{t.title}</h1>
      <p className='mt-4 max-w-[60ch] text-lg text-muted-foreground'>{t.subtitle}</p>
      <div className='mt-12'>
        <PricingTable headingLevel='h2' />
      </div>
      <div className='mt-8 flex flex-wrap items-center justify-between gap-4'>
        <p className='max-w-2xl text-sm text-muted-foreground'>{t.footnote}</p>
        <Button asChild variant='ghost' size='sm'>
          <Link href='/compare'>
            {t.compareCta}
            <ArrowRight className='size-4' />
          </Link>
        </Button>
      </div>
    </div>
  );
}
