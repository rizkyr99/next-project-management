'use client';

import { useLocale } from '@/components/locale-provider';
import { HELP_ARTICLES_BY_LOCALE, HELP_UI, helpArticle } from '@/features/help/articles';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

export function HelpArticleContent({ slug }: Readonly<{ slug: string }>) {
  const { locale } = useLocale();
  const ui = HELP_UI[locale];
  const article = helpArticle(slug, locale) ?? helpArticle(slug, 'en');
  if (!article) return null;
  const others = HELP_ARTICLES_BY_LOCALE[locale].filter((a) => a.slug !== article.slug);

  return (
    <article className='mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24'>
      <Link
        href='/help'
        className='inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground'>
        <ArrowLeft className='size-4' aria-hidden />
        {ui.allGuides}
      </Link>
      <h1 className='mt-6 font-display text-4xl font-bold tracking-[-0.035em] sm:text-5xl'>{article.title}</h1>
      <p className='mt-4 max-w-[60ch] text-lg text-muted-foreground'>{article.summary}</p>

      <div className='mt-12 space-y-12'>
        {article.sections.map((section) => (
          <section key={section.heading} aria-labelledby={`h-${section.heading}`} className='space-y-4'>
            <h2 id={`h-${section.heading}`} className='font-display text-2xl font-bold tracking-[-0.02em]'>
              {section.heading}
            </h2>
            {section.steps && (
              <ol className='list-decimal space-y-2 pl-6 leading-relaxed text-foreground/90 marker:text-muted-foreground'>
                {section.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            )}
            {section.paragraphs?.map((p) => (
              <p key={p} className='max-w-[68ch] leading-relaxed text-foreground/90'>
                {p}
              </p>
            ))}
          </section>
        ))}
      </div>

      <nav aria-label={ui.moreGuides} className='mt-16 border-t pt-8'>
        <h2 className='text-sm font-medium text-muted-foreground'>{ui.moreGuides}</h2>
        <ul className='mt-3 space-y-2'>
          {others.map((a) => (
            <li key={a.slug}>
              <Link href={`/help/${a.slug}`} className='underline-offset-4 hover:underline'>
                {a.title}
              </Link>
            </li>
          ))}
        </ul>
        <p className='mt-8 text-sm text-muted-foreground'>{ui.stillStuck}</p>
      </nav>
    </article>
  );
}
