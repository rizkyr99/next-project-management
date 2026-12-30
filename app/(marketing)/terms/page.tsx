import { TermsContent } from '../_components/terms-content';
import { pageMetadata } from '../_lib/page-metadata';

export const metadata = pageMetadata({
  title: 'Terms of service',
  description: 'The terms for using Tide.',
  path: '/terms',
});

export default function TermsPage() {
  return <TermsContent />;
}
