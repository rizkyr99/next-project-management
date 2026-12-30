import { HELP_ARTICLES, helpArticle } from '@/features/help/articles';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HelpArticleContent } from '../../_components/help-article-content';
import { pageMetadata } from '../../_lib/page-metadata';

export function generateStaticParams() {
  return HELP_ARTICLES.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const article = helpArticle((await params).slug);
  if (!article) return {};
  return pageMetadata({
    title: `${article.title} · Help`,
    description: article.summary,
    path: `/help/${article.slug}`,
    card: 'help',
  });
}

/** E5: one help article. */
export default async function HelpArticlePage({ params }: Readonly<{ params: Promise<{ slug: string }> }>) {
  const article = helpArticle((await params).slug);
  if (!article) notFound();
  return <HelpArticleContent slug={article.slug} />;
}
