import { HeroShot } from './_components/hero-shot';
import { HomeContent } from './_components/home-content';
import { pageMetadata } from './_lib/page-metadata';

export const metadata = pageMetadata({
  title: 'Home',
  fullTitle: 'Tide: project management for studios and agencies',
  description:
    'Run client projects without the email chains. Flat monthly workspace pricing, six project views, milestones, built-in client approvals, and native OAuth 2.1 MCP for AI agents.',
  path: '/',
});

export default function LandingPage() {
  return <HomeContent hero={<HeroShot />} />;
}
