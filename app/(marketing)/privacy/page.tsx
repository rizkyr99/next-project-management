import type { Metadata } from 'next';
import { PrivacyContent } from '../_components/privacy-content';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'What Tide collects, why, who processes it, and how to delete it.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return <PrivacyContent />;
}
