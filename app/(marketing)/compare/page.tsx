import type { Metadata } from 'next';
import { CompareContent } from '../_components/compare-content';

export const metadata: Metadata = {
  title: 'Compare Tide',
  description:
    'See how Tide’s flat monthly workspace pricing, free client guests, approvals and built-in MCP compare to Linear, Asana, ClickUp and Basecamp.',
  alternates: { canonical: '/compare' },
};

export default function ComparePage() {
  return <CompareContent />;
}
