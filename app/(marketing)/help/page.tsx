import type { Metadata } from 'next';
import { HelpIndexContent } from '../_components/help-index-content';

export const metadata: Metadata = {
  title: 'Help',
  description:
    'How to set up Tide, work with clients, use templates, connect AI agents via MCP, and how plans, billing and the trial work.',
  alternates: { canonical: '/help' },
};

/** E5: the help centre's index. */
export default function HelpPage() {
  return <HelpIndexContent />;
}
