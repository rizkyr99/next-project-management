import type { Metadata } from 'next';
import { ChangelogContent } from '../_components/changelog-content';

export const metadata: Metadata = {
  title: 'Changelog',
  description: 'Recent updates, improvements and new capabilities shipped in Tide.',
  alternates: { canonical: '/changelog' },
};

export default function ChangelogPage() {
  return <ChangelogContent />;
}
