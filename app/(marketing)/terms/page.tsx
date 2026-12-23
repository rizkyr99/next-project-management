import type { Metadata } from 'next';
import { TermsContent } from '../_components/terms-content';

export const metadata: Metadata = {
  title: 'Terms of service',
  description: 'The terms for using Tide.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return <TermsContent />;
}
