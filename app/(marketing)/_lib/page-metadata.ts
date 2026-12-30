import { SITE_NAME } from '@/lib/site';
import type { Metadata } from 'next';

/** Share cards in public/og, made by e2e/marketing-shots.spec.ts. */
export type ShareCard = 'home' | 'features' | 'mcp' | 'compare' | 'pricing' | 'changelog' | 'help';

/**
 * A public page's title, description, canonical URL and link preview. Next
 * replaces the root layout's `openGraph` and `twitter` as a whole, so each
 * page needs its own complete ones to be shared under its own name.
 */
export function pageMetadata({
  title,
  fullTitle = `${title} · ${SITE_NAME}`,
  description,
  path,
  card = 'home',
}: {
  title: string;
  /** Used as is, for a title that already names Tide. */
  fullTitle?: string;
  description: string;
  path: string;
  card?: ShareCard;
}): Metadata {
  const images = [{ url: `/og/${card}.jpg`, width: 1200, height: 630, alt: fullTitle }];
  return {
    title: { absolute: fullTitle },
    description,
    alternates: { canonical: path },
    openGraph: { type: 'website', siteName: SITE_NAME, title: fullTitle, description, url: path, images },
    twitter: { card: 'summary_large_image', title: fullTitle, description, images },
  };
}
