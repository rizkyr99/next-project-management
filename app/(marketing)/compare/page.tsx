import { CompareContent } from '../_components/compare-content';
import { pageMetadata } from '../_lib/page-metadata';

export const metadata = pageMetadata({
  title: 'Compare Tide',
  description:
    'See how Tide’s flat monthly workspace pricing, free client guests, approvals and built-in MCP compare to Linear, Asana, ClickUp and Basecamp.',
  path: '/compare',
  card: 'compare',
});

export default function ComparePage() {
  return <CompareContent />;
}
