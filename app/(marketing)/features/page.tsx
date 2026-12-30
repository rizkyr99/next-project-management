import { FeaturesContent } from '../_components/features-content';
import { pageMetadata } from '../_lib/page-metadata';

export const metadata = pageMetadata({
  title: 'Features',
  description:
    'Six project views, milestones, a workspace timeline, built-in client portals and approvals, task identifiers, team calls, and an OAuth 2.1 MCP server for AI agents.',
  path: '/features',
  card: 'features',
});

export default function FeaturesPage() {
  return <FeaturesContent />;
}
