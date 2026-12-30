'use client';

import { useLocale } from '@/components/locale-provider';
import { Button } from '@/components/ui/button';
import { MARKETING_COPY } from '@/lib/i18n/marketing';
import Link from 'next/link';

export function ChangelogContent() {
  const { locale } = useLocale();
  const t = MARKETING_COPY[locale].changelogPage;

  return (
    <div className='mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-24'>
      <p className='text-xs font-semibold uppercase tracking-wider text-primary dark:text-blue-400'>{t.eyebrow}</p>
      <h1 className='font-display mt-3 text-4xl font-bold tracking-[-0.035em] sm:text-5xl'>{t.title}</h1>
      <p className='mt-4 max-w-[58ch] text-lg text-muted-foreground'>{t.subtitle}</p>

      <ol className='mt-14 space-y-12 border-l pl-6 sm:pl-8'>
        {t.releases.map((rel) => (
          <li key={rel.title} className='relative'>
            <span
              aria-hidden
              className='absolute -left-[31px] top-1.5 size-3 rounded-full border-2 border-primary bg-background sm:-left-[39px]'
            />
            <div className='flex flex-wrap items-center gap-2 text-xs'>
              <time className='font-medium text-muted-foreground'>{rel.date}</time>
              <span className='rounded-full bg-primary/10 px-2.5 py-0.5 font-medium text-primary dark:text-blue-400'>{rel.tag}</span>
            </div>
            <h2 className='font-display mt-2 text-2xl font-bold tracking-tight'>{rel.title}</h2>
            <p className='mt-2.5 leading-relaxed text-muted-foreground'>{rel.summary}</p>
            <ul className='mt-4 space-y-1.5 text-sm text-muted-foreground'>
              {rel.highlights.map((h) => (
                <li key={h} className='flex gap-2'>
                  <span className='text-primary dark:text-blue-400' aria-hidden>
                    •
                  </span>
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>

      <div className='mt-16 flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-mist p-6 sm:p-8'>
        <div>
          <h2 className='font-display text-xl font-bold tracking-tight'>{t.bottomTitle}</h2>
          <p className='mt-1 text-sm text-mist-foreground'>{t.bottomSubtitle}</p>
        </div>
        <Button asChild>
          <Link href='/register'>{t.bottomCta}</Link>
        </Button>
      </div>
    </div>
  );
}
