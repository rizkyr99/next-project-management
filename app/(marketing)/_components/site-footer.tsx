'use client';

import { Logo } from '@/components/brand/logo';
import { useLocale } from '@/components/locale-provider';
import { MARKETING_COPY } from '@/lib/i18n/marketing';
import { STUDIO_NAME, STUDIO_URL } from '@/lib/site';
import Link from 'next/link';

export function SiteFooter() {
  const { locale } = useLocale();
  const copy = MARKETING_COPY[locale];

  const productLinks = [
    { href: '/features', label: copy.nav.features },
    { href: '/mcp', label: copy.footer.mcpLabel },
    { href: '/compare', label: copy.nav.compare },
    { href: '/pricing', label: copy.nav.pricing },
    { href: '/changelog', label: copy.nav.changelog },
  ];

  const resourceLinks = [
    { href: '/help', label: copy.footer.help },
    { href: '/privacy', label: copy.footer.privacy },
    { href: '/terms', label: copy.footer.terms },
    { href: '/login', label: copy.footer.login },
  ];

  return (
    <footer className='border-t'>
      <div className='mx-auto max-w-6xl px-4 py-12 sm:px-6'>
        <div className='flex flex-col gap-10 sm:flex-row sm:items-start sm:justify-between'>
          <div className='max-w-xs space-y-2.5'>
            <Logo />
            <p className='text-sm text-muted-foreground'>{copy.footer.tagline}.</p>
            <p className='text-xs text-muted-foreground'>
              {copy.footer.builtBy}{' '}
              <a
                href={STUDIO_URL}
                target='_blank'
                rel='noopener noreferrer'
                className='font-medium text-foreground underline-offset-4 hover:underline'>
                {STUDIO_NAME}
              </a>
            </p>
          </div>
          <nav aria-label='Footer' className='grid grid-cols-2 gap-10 text-sm sm:gap-16'>
            <div className='space-y-3'>
              <p className='font-medium text-foreground'>{copy.footer.productHeading}</p>
              <ul className='space-y-2'>
                {productLinks.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className='text-muted-foreground hover:text-foreground'>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div className='space-y-3'>
              <p className='font-medium text-foreground'>{copy.footer.resourcesHeading}</p>
              <ul className='space-y-2'>
                {resourceLinks.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className='text-muted-foreground hover:text-foreground'>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        </div>
        <div className='mt-10 border-t pt-6 text-xs text-muted-foreground'>
          © {new Date().getFullYear()}{' '}
          <a
            href={STUDIO_URL}
            target='_blank'
            rel='noopener noreferrer'
            className='hover:text-foreground hover:underline underline-offset-4'>
            {STUDIO_NAME}
          </a>
          . {copy.footer.rights}
        </div>
      </div>
    </footer>
  );
}
