import { HelpIndexContent } from '../_components/help-index-content';
import { pageMetadata } from '../_lib/page-metadata';

export const metadata = pageMetadata({
  title: 'Help',
  description:
    'How to set up Tide, work with clients, use templates, connect AI agents via MCP, and how plans, billing and the trial work.',
  path: '/help',
  card: 'help',
});

/** E5: the help centre's index. */
export default function HelpPage() {
  return <HelpIndexContent />;
}
