import { ChangelogContent } from '../_components/changelog-content';
import { pageMetadata } from '../_lib/page-metadata';

export const metadata = pageMetadata({
  title: 'Changelog',
  description: 'Recent updates, improvements and new capabilities shipped in Tide.',
  path: '/changelog',
  card: 'changelog',
});

export default function ChangelogPage() {
  return <ChangelogContent />;
}
