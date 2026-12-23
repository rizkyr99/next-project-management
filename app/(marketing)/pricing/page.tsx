import type { Metadata } from 'next';
import { PLAN_DETAILS } from '@/lib/plans';
import { PricingContent } from '../_components/pricing-content';

export const metadata: Metadata = {
  title: 'Pricing',
  description: `Tide is free for a team of up to three. Flat workspace plans start at $${PLAN_DETAILS.pro.priceMonthly}/month with no per-seat fees.`,
  alternates: { canonical: '/pricing' },
};

export default function PricingPage() {
  return <PricingContent />;
}
