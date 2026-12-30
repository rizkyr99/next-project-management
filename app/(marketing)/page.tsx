import type { Metadata } from 'next';
import { HeroShot } from './_components/hero-shot';
import { HomeContent } from './_components/home-content';

export const metadata: Metadata = {
  title: { absolute: 'Tide: project management for studios and agencies' },
  description:
    'Run client projects without the email chains. Flat monthly workspace pricing, six project views, milestones, built-in client approvals, and native OAuth 2.1 MCP for AI agents.',
  alternates: { canonical: '/' },
};

export default function LandingPage() {
  return <HomeContent hero={<HeroShot />} />;
}
