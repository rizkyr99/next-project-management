import { PLAN_DETAILS } from '@/lib/plans';
import { PricingContent } from '../_components/pricing-content';
import { pageMetadata } from '../_lib/page-metadata';

export const metadata = pageMetadata({
  title: 'Pricing',
  description: `Tide is free for a team of up to three. Flat workspace plans start at $${PLAN_DETAILS.pro.priceMonthly}/month with no per-seat fees.`,
  path: '/pricing',
  card: 'pricing',
});

export default function PricingPage() {
  return <PricingContent />;
}
