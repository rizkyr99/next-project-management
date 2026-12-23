import type { Metadata } from 'next';
import { PricingTable } from '../_components/pricing-table';
import { PLAN_DETAILS, TRIAL_DAYS } from '@/lib/plans';

export const metadata: Metadata = {
  title: 'Pricing',
  description: `Tide is free for a team of up to three. Flat workspace plans start at $${PLAN_DETAILS.pro.priceMonthly}/month with no per-seat fees.`,
  alternates: { canonical: '/pricing' },
};

export default function PricingPage() {
  return (
    <div className='mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24'>
      <h1 className='font-display text-4xl font-bold tracking-[-0.035em] sm:text-5xl'>Pricing</h1>
      <p className='mt-4 max-w-[60ch] text-lg text-muted-foreground'>
        Every new workspace starts with {TRIAL_DAYS} days of Studio, no card needed. After that, stay on Free for a
        team of up to three, or pick a flat monthly workspace plan with no per-seat fees. The owner can upgrade or
        cancel from workspace settings whenever they like.
      </p>
      <div className='mt-12'>
        <PricingTable headingLevel='h2' />
      </div>
      <p className='mt-8 text-sm text-muted-foreground'>
        Prices are flat per workspace per month and are billed through Polar, with local currency options where
        available. Taxes may apply depending on where you are.
      </p>
    </div>
  );
}
