'use client';

import { useLocale } from '@/components/locale-provider';
import { HELP_ARTICLES_BY_LOCALE, HELP_UI } from '@/features/help/articles';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

export function HelpIndexContent() {
  const { locale } = useLocale();
  const ui = HELP_UI[locale];
  const articles = HELP_ARTICLES_BY_LOCALE[locale];

  return (
    <div className='mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24'>
      <h1 className='font-display text-4xl font-bold tracking-[-0.035em] sm:text-5xl'>{ui.title}</h1>
      <p className='mt-4 max-w-[60ch] text-lg text-muted-foreground'>{ui.subtitle}</p>
      <ul aria-label={ui.guidesAria} className='mt-12 divide-y border-y'>
        {articles.map((a) => (
          <li key={a.slug}>
            <Link href={`/help/${a.slug}`} className='group flex items-center gap-4 py-6'>
              <span className='min-w-0 flex-1'>
                <span className='block font-display text-xl font-bold tracking-[-0.02em] underline-offset-4 group-hover:underline'>
                  {a.title}
                </span>
                <span className='mt-1 block text-muted-foreground'>{a.summary}</span>
              </span>
              <ArrowRight className='size-5 shrink-0 text-muted-foreground' aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
