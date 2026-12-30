import { PrivacyContent } from '../_components/privacy-content';
import { pageMetadata } from '../_lib/page-metadata';

export const metadata = pageMetadata({
  title: 'Privacy policy',
  description: 'What Tide collects, why, who processes it, and how to delete it.',
  path: '/privacy',
});

export default function PrivacyPage() {
  return <PrivacyContent />;
}
