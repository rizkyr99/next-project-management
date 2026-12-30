import type { Metadata } from 'next';
import { FeaturesContent } from '../_components/features-content';

export const metadata: Metadata = {
  title: 'Features',
  description:
    'Six project views, milestones, a workspace timeline, built-in client portals and approvals, task identifiers, team calls, and an OAuth 2.1 MCP server for AI agents.',
  alternates: { canonical: '/features' },
};

export default function FeaturesPage() {
  return <FeaturesContent />;
}
